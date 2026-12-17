/**
 * Pretend agents for the popover preview: four stores whose summaries are
 * fixed numbers, so every state of the popover can be rendered side by side
 * without a live Paseo. Nothing here is measured; the figures only have to
 * be plausible and to exercise the rows.
 */

import type { AgentSpeedStore } from "../../client/store";
import type { TurnSummary } from "../../client/meter";
import type { TeamView } from "../../client/team";
import type { SessionTotals } from "../../shared/totals";
import type { PricingSnapshot } from "../../shared/cost";
import type { Rate } from "../../shared/pricing";

/** A made-up price list, per million tokens. */
export const RATE: Rate = { input: 1.2, cached: 0.3, output: 4.2 };
export const PRICED = "local/auto/glm-5.4";
export const ESTIMATE_ONLY = "local/auto/tiny";

export const snapshot: PricingSnapshot = {
  source: "~/.pi/agent/models.json",
  error: null,
  models: { "auto/glm-5.4": RATE },
  defaultRate: null,
  overrides: {},
};

const empty: TurnSummary = {
  outTokens: null,
  estTokens: 0,
  approx: true,
  decodeMs: 0,
  waitMs: 0,
  prefillMs: null,
  totalMs: null,
  userWaitMs: 0,
  waiting: false,
  delegatedMs: 0,
  delegated: false,
  toolMs: 0,
  tooling: false,
  tokPerSecDecode: null,
  tokPerSecTurn: null,
  steps: 0,
  calls: 0,
  inputTokens: 0,
  cachedTokens: 0,
  cacheWriteTokens: 0,
  promptTokens: 0,
  cacheHitRate: null,
  partial: false,
  observedMs: null,
  firstStepPromptTokens: null,
  firstStepCachedTokens: null,
  thinkingTokens: 0,
  unattributedTokens: 0,
  implausibleTokens: 0,
};

export function makeStore(opts: {
  model: string;
  phase: "idle" | "running" | "completed" | "failed";
  summary: Partial<TurnSummary>;
  /** [used, max] of the context window; null when the provider reports none. */
  ctx?: [number, number] | null;
  sawUsage: boolean;
  /** What a running agent's live rate reads, in tok/s. */
  live?: number | null;
}): AgentSpeedStore {
  const state = {
    phase: opts.phase,
    pausedAt: null,
    steps: [],
    ctxUsed: opts.ctx ? opts.ctx[0] : null,
    ctxMax: opts.ctx ? opts.ctx[1] : null,
    sawUsage: opts.sawUsage,
    turnId: opts.phase === "idle" ? null : "t1",
    startedAt: 1,
    endedAt: opts.phase === "running" ? null : 2,
  };
  const summary: TurnSummary = { ...empty, ...opts.summary };
  return {
    agentId: "agent-preview",
    get state() {
      return state;
    },
    get provider() {
      return "local" as string | null;
    },
    get model() {
      return opts.model as string | null;
    },
    subscribe: () => () => undefined,
    getSnapshot: () => state as never,
    get everSawUsage() {
      return opts.sawUsage;
    },
    setIdentity: () => undefined,
    dispatch: () => undefined,
    liveTokPerSec: () => (opts.phase === "running" ? opts.live ?? null : null),
    summary: () => summary,
    usageTrace: () => [],
    isRunning: () => opts.phase === "running",
  } as unknown as AgentSpeedStore;
}

/** A finished turn on a model that reports usage: exact tokens, a warm cache. */
export const used = makeStore({
  model: PRICED,
  phase: "completed",
  sawUsage: true,
  ctx: [48000, 200000],
  summary: {
    outTokens: 20800,
    estTokens: 20800,
    approx: false,
    inputTokens: 204200,
    cachedTokens: 2300000,
    promptTokens: 2504200,
    cacheHitRate: 0.9184,
    tokPerSecDecode: 72.4,
    tokPerSecTurn: 61.0,
    prefillMs: 7000,
    totalMs: 228000,
    toolMs: 8400,
    steps: 12,
    calls: 12,
    decodeMs: 287000,
    thinkingTokens: 900,
    firstStepPromptTokens: 31000,
    firstStepCachedTokens: 28000,
  },
});

/** A finished turn on a model that reports no usage: every number is an estimate. */
export const estimated = makeStore({
  model: ESTIMATE_ONLY,
  phase: "completed",
  sawUsage: false,
  summary: { estTokens: 1600, approx: true, tokPerSecDecode: 7.24, prefillMs: 7000, totalMs: 228000, toolMs: 8400 },
});

/** A running turn inside a tool call, with a subagent at work. */
export const running = makeStore({
  model: PRICED,
  phase: "running",
  sawUsage: true,
  ctx: [112000, 200000],
  live: 95.3,
  summary: {
    outTokens: 3100,
    estTokens: 4900,
    approx: true,
    inputTokens: 98000,
    cachedTokens: 1400000,
    promptTokens: 1498000,
    cacheHitRate: 0.9346,
    tokPerSecDecode: 88.1,
    prefillMs: 4200,
    totalMs: 96000,
    toolMs: 21000,
    tooling: true,
    steps: 5,
    calls: 5,
    delegatedMs: 12000,
    delegated: true,
  },
});

/** An agent that has not run a turn since the plugin attached. */
export const idle = makeStore({ model: PRICED, phase: "idle", sawUsage: false, summary: {} });

export const teamView: TeamView = {
  members: [
    { id: "child-1", title: "reviewer", model: null, running: true, liveTokPerSec: 61.2, estTokens: 4200, approx: false },
    { id: "child-2", title: "writer", model: null, running: false, liveTokPerSec: null, estTokens: 12500, approx: false },
  ],
  running: 1,
  liveTokPerSec: 61.2,
  estTokens: 16700,
  approx: false,
};

/** Eleven finished turns behind the current one. */
export const session: SessionTotals = { input: 2_100_000, cached: 23_000_000, output: 210_000, turns: 11, lastEndedAt: 1 };
