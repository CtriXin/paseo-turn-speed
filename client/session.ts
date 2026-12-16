import { addTokens, emptyTotals, type SessionTotals } from "../shared/totals";
import type { BillableTokens } from "../shared/pricing";

/** Tokens each agent has used over its finished turns, kept for the
 * session total in the popover.
 *
 * The meter only knows the turn in front of it: a finished turn's numbers
 * go with the next one. This ledger adds every finished turn to its agent's
 * running total, holds it in memory for the popover, and writes it out in
 * the background so the total survives a reload. Pure bookkeeping with a
 * timer, so it is a closure factory like the store and unit-testable with
 * `node --test`.
 *
 * Deliberately not a class: the Paseo client compiler bundles classes as
 * anonymous `class {` expressions, which Hermes rejects. */

export interface SessionLedgerDeps {
  /** Add what each agent used since the last flush to its stored total.
   * The record holds increments, not totals: two clients counting the same
   * daemon then add up instead of one overwriting the other. Resolve false
   * when the write did not land; the increments are then kept for the next
   * attempt. */
  flush(increments: Record<string, SessionTotals>): Promise<boolean>;
  /** Agents kept; past it the one that finished a turn longest ago goes. */
  maxAgents?: number;
  /** How long a finished turn waits for company before it is written. */
  flushMs?: number;
  now?(): number;
}

export interface SessionLedger {
  /** Start from what an earlier run stored. What was counted here and not
   * yet written is added on top of it, so nothing is counted twice. */
  load(stored: Record<string, SessionTotals>): void;
  /** Add a finished turn. The same `turnKey` for one agent is counted once,
   * so a turn the meter ends twice (a provisional close, then the real
   * event) is not paid for twice. Resolve whether it was counted. */
  record(agentId: string, turnKey: string, tokens: BillableTokens): boolean;
  get(agentId: string): SessionTotals | null;
  subscribe(listener: () => void): () => void;
  /** Write out what is pending and stop the timer. */
  close(): Promise<void>;
}

const DEFAULT_MAX_AGENTS = 300;
const DEFAULT_FLUSH_MS = 1500;

/** Fold an increment into a total: tokens and turns add up, and the time
 * of the last finished turn is the later of the two. */
export function foldIncrement(total: SessionTotals, increment: SessionTotals): SessionTotals {
  return {
    input: total.input + increment.input,
    cached: total.cached + increment.cached,
    output: total.output + increment.output,
    turns: total.turns + increment.turns,
    lastEndedAt: Math.max(total.lastEndedAt, increment.lastEndedAt),
  };
}

export function createSessionLedger(deps: SessionLedgerDeps): SessionLedger {
  const maxAgents = deps.maxAgents ?? DEFAULT_MAX_AGENTS;
  const flushMs = deps.flushMs ?? DEFAULT_FLUSH_MS;
  const now = () => (deps.now ? deps.now() : Date.now());
  const agents = new Map<string, SessionTotals>();
  const lastKeys = new Map<string, string>();
  const increments = new Map<string, SessionTotals>();
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let flushing: Promise<boolean> | null = null;
  let closed = false;

  const emit = (): void => {
    for (const listener of listeners) {
      try {
        listener();
      } catch {
        // A render failure must not break the bookkeeping.
      }
    }
  };

  /** Past the cap, drop the agent whose last turn ended longest ago. The
   * one just counted is never the oldest: it ended now. */
  const trim = (justCounted: string): void => {
    while (agents.size > maxAgents) {
      let oldest: string | null = null;
      let oldestAt = Number.POSITIVE_INFINITY;
      for (const [id, totals] of agents) {
        if (id === justCounted) continue;
        if (totals.lastEndedAt < oldestAt) {
          oldest = id;
          oldestAt = totals.lastEndedAt;
        }
      }
      if (oldest === null) return;
      agents.delete(oldest);
      lastKeys.delete(oldest);
    }
  };

  const flushNow = (): Promise<boolean> => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (flushing) return flushing;
    if (increments.size === 0) return Promise.resolve(true);
    const batch = new Map(increments);
    increments.clear();
    const keep = (): void => {
      // Keep the batch for the next attempt, added to whatever was counted
      // while it was out.
      for (const [id, increment] of batch) {
        increments.set(id, foldIncrement(increments.get(id) ?? emptyTotals(), increment));
      }
    };
    const run = deps
      .flush(Object.fromEntries(batch))
      .then((ok) => {
        if (!ok) keep();
        return ok;
      })
      .catch(() => {
        keep();
        return false;
      })
      .finally(() => {
        flushing = null;
      });
    flushing = run;
    return run;
  };

  const schedule = (): void => {
    if (closed || timer !== null) return;
    timer = setTimeout(() => {
      timer = null;
      void flushNow();
    }, flushMs);
  };

  return {
    load(stored) {
      const keep = new Map(increments);
      agents.clear();
      for (const [id, totals] of Object.entries(stored ?? {})) {
        if (totals && Number.isFinite(totals.turns) && totals.turns >= 0) {
          agents.set(id, totals);
        }
      }
      for (const [id, increment] of keep) {
        agents.set(id, foldIncrement(agents.get(id) ?? emptyTotals(), increment));
      }
      emit();
    },
    record(agentId, turnKey, tokens) {
      if (closed) return false;
      if (lastKeys.get(agentId) === turnKey) return false;
      lastKeys.set(agentId, turnKey);
      const at = now();
      const next = addTokens(agents.get(agentId) ?? emptyTotals(), tokens, at);
      agents.set(agentId, next);
      increments.set(agentId, foldIncrement(increments.get(agentId) ?? emptyTotals(), addTokens(emptyTotals(), tokens, at)));
      trim(agentId);
      schedule();
      emit();
      return true;
    },
    get(agentId) {
      return agents.get(agentId) ?? null;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    close() {
      closed = true;
      return flushNow().then(() => undefined);
    },
  };
}
