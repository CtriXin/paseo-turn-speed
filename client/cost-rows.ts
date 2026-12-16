import type { TurnSummary } from "./meter";
import { fmtTokensSI } from "./format";
import type { SessionTotals } from "../shared/totals";
import type { Strings } from "../shared/i18n";
import {
  EMPTY_CATALOG,
  billableTokens,
  costOf,
  fmtUsd,
  resolveRate,
  type BillableTokens,
  type PricingCatalog,
} from "../shared/pricing";

/** The popover's cost lines, derived from what the meter and the ledger
 * already hold. Pure, so what the lines say is tested without rendering. */

export interface CostRows {
  /** The turn's estimated cost, `≈$0.0123`: null when nothing prices the
   * model or the turn used no tokens. */
  turnCost: string | null;
  /** What the agent has used over its finished turns — the cost when the
   * model is priced, the tokens otherwise; null before the first turn. */
  session: string | null;
}

export function costRows(
  summary: TurnSummary,
  model: string | null,
  totals: SessionTotals | null,
  catalog: PricingCatalog | null,
  t: Strings,
): CostRows {
  const rate = resolveRate(model, catalog ?? EMPTY_CATALOG).rate;
  const turnCost = costOf(billableTokens(summary), rate);
  const sessionTokens: BillableTokens | null =
    totals && totals.turns > 0
      ? { input: totals.input, cached: totals.cached, output: totals.output }
      : null;
  const sessionCost = sessionTokens ? costOf(sessionTokens, rate) : null;
  return {
    turnCost: turnCost === null ? null : `\u2248${fmtUsd(turnCost)}`,
    session:
      sessionTokens === null
        ? null
        : sessionCost === null
          ? t.sessionTokens(
              fmtTokensSI(sessionTokens.input + sessionTokens.cached + sessionTokens.output),
              totals ? totals.turns : 0,
            )
          : t.sessionTotal(`\u2248${fmtUsd(sessionCost)}`, totals ? totals.turns : 0),
  };
}
