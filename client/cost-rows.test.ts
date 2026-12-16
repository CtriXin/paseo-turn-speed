import assert from "node:assert/strict";
import test from "node:test";
import { costRows } from "./cost-rows";
import type { TurnSummary } from "./meter";
import { stringsFor } from "../shared/i18n";
import { EMPTY_CATALOG, type PricingCatalog } from "../shared/pricing";

const summary: TurnSummary = {
  outTokens: 20800,
  estTokens: 20800,
  approx: false,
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
  steps: 1,
  calls: 1,
  inputTokens: 204200,
  cachedTokens: 2300000,
  cacheWriteTokens: 0,
  promptTokens: 2504200,
  cacheHitRate: 0.9184,
  partial: false,
  observedMs: null,
  firstStepPromptTokens: null,
  firstStepCachedTokens: null,
  thinkingTokens: 0,
  unattributedTokens: 0,
  implausibleTokens: 0,
};

const catalog: PricingCatalog = {
  models: { "auto/glm-5.4": { input: 1.2, cached: 0.3, output: 4.2 } },
  defaultRate: null,
  overrides: {},
};

test("a priced model gets the turn's cost, with the sign that says it is an estimate", () => {
  const rows = costRows(summary, "local/auto/glm-5.4", null, catalog, stringsFor("zh"));
  // 0.2042M x 1.2 + 2.3M x 0.3 + 0.0208M x 4.2.
  assert.equal(rows.turnCost, "\u2248$1.0224");
  assert.equal(rows.session, null);
});

test("an unpriced model, or a turn with no tokens, shows no cost", () => {
  assert.equal(costRows(summary, "unlisted-model", null, catalog, stringsFor("zh")).turnCost, null);
  assert.equal(costRows(summary, "local/auto/glm-5.4", null, null, stringsFor("zh")).turnCost, null);
  assert.equal(costRows(summary, "local/auto/glm-5.4", null, EMPTY_CATALOG, stringsFor("zh")).turnCost, null);
  const empty = { ...summary, promptTokens: 0, estTokens: 0 };
  assert.equal(costRows(empty, "local/auto/glm-5.4", null, catalog, stringsFor("zh")).turnCost, null);
});

test("the session line carries the cost when priced and the tokens otherwise, in either language", () => {
  const totals = { input: 2_100_000, cached: 23_000_000, output: 210_000, turns: 11, lastEndedAt: 1 };
  const zh = costRows(summary, "local/auto/glm-5.4", totals, catalog, stringsFor("zh"));
  assert.equal(zh.session, "\u2248$10.3020 · 11 回合");
  const en = costRows(summary, "local/auto/glm-5.4", totals, catalog, stringsFor("en"));
  assert.equal(en.session, "\u2248$10.3020 · 11 turns");
  const unpriced = costRows(summary, "unlisted-model", totals, catalog, stringsFor("zh"));
  assert.equal(unpriced.session, "25.3M Token · 11 回合");
  const one = costRows(summary, "unlisted-model", { ...totals, turns: 1 }, catalog, stringsFor("en"));
  assert.equal(one.session, "25.3M tok · 1 turn");
});

test("an agent with no finished turn has no session line", () => {
  assert.equal(costRows(summary, "local/auto/glm-5.4", null, catalog, stringsFor("zh")).session, null);
  const none = { input: 0, cached: 0, output: 0, turns: 0, lastEndedAt: 0 };
  assert.equal(costRows(summary, "local/auto/glm-5.4", none, catalog, stringsFor("zh")).session, null);
});
