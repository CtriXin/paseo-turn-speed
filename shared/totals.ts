import type { BillableTokens } from "./pricing";

/** What one agent has used over its finished turns. Kept apart from the
 * settings definition that stores it, because this half is plain logic and
 * is loaded wherever the ledger is. */
export interface SessionTotals {
  input: number;
  cached: number;
  output: number;
  turns: number;
  /** When the agent's last finished turn ended, in epoch milliseconds. */
  lastEndedAt: number;
}

export function emptyTotals(): SessionTotals {
  return { input: 0, cached: 0, output: 0, turns: 0, lastEndedAt: 0 };
}

/** A total after one more finished turn. */
export function addTokens(totals: SessionTotals, tokens: BillableTokens, at: number): SessionTotals {
  return {
    input: totals.input + tokens.input,
    cached: totals.cached + tokens.cached,
    output: totals.output + tokens.output,
    turns: totals.turns + 1,
    lastEndedAt: at,
  };
}
