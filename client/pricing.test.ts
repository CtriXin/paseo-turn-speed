import assert from "node:assert/strict";
import test from "node:test";
import {
  billableTokens,
  costOf,
  estimateCost,
  fmtUsd,
  normalizeModelId,
  resolveRate,
  type PricingCatalog,
  type Rate,
} from "../shared/pricing";

const catalog: PricingCatalog = {
  models: {
    "auto/glm-5.4": { input: 1.2, cached: 0.3, output: 4.2 },
    "auto/k3": { input: 1, cached: 0.1, output: 2 },
    "a/b/v2": { input: 5, cached: 0.5, output: 10 },
    "b/v2": { input: 6, cached: 0.6, output: 12 },
  },
  defaultRate: null,
  overrides: { "local/auto/k3": { input: 9, cached: 0.9, output: 9 } },
};

test("a provider tag is not part of the model's name", () => {
  assert.equal(normalizeModelId("custom:local/auto/glm-5.4"), "local/auto/glm-5.4");
  assert.equal(normalizeModelId("  auto/glm-5.4 "), "auto/glm-5.4");
  assert.equal(normalizeModelId("gpt-6.3-astra"), "gpt-6.3-astra");
});

test("a model is found by its exact id, then by a provider prefix, then by its last segment", () => {
  assert.equal(resolveRate("auto/glm-5.4", catalog).via, "exact");
  const prefixed = resolveRate("local/auto/glm-5.4", catalog);
  assert.equal(prefixed.via, "suffix");
  assert.equal(prefixed.rate.output, 4.2);
  assert.deepEqual(resolveRate("custom:local/auto/glm-5.4", catalog), prefixed);
  const bare = resolveRate("glm-5.4", catalog);
  assert.equal(bare.via, "segment");
  const bySegment: Rate | null = bare.rate;
  assert.ok(bySegment);
  assert.equal(bySegment.input, 1.2);
});

test("the longest key wins when two keys share a tail", () => {
  const match = resolveRate("x/a/b/v2", catalog);
  assert.equal(match.key, "a/b/v2");
  const longest: Rate | null = match.rate;
  assert.ok(longest);
  assert.equal(longest.input, 5);
});

test("a hand-set rate wins over the source, and the default rate catches the rest", () => {
  const override = resolveRate("local/auto/k3", catalog);
  assert.equal(override.key, "local/auto/k3");
  assert.equal(override.rate.output, 9);
  assert.deepEqual(resolveRate("custom:local/auto/k3", catalog).rate, override.rate);

  const withDefault: PricingCatalog = { ...catalog, defaultRate: { input: 2, cached: 0.2, output: 6 } };
  assert.equal(resolveRate("unlisted-model", withDefault).via, "default");
  assert.equal(resolveRate("unlisted-model", catalog).rate, null);
  assert.equal(resolveRate(null, catalog).rate, null);
  assert.equal(resolveRate("   ", catalog).rate, null);
});

test("the computed share of the prompt is the prompt minus what the cache served", () => {
  // The caller need not know whether the provider counts its cache reads on
  // top of the prompt or inside it: in both shapes `promptTokens` is the
  // whole prompt and `cachedTokens` the part the cache served.
  const tokens = billableTokens({ promptTokens: 1_000, cachedTokens: 900, cacheWriteTokens: 0, estTokens: 50 });
  assert.deepEqual(tokens, { input: 100, cached: 900, output: 50 });
  // A cold prompt has nothing to subtract.
  assert.deepEqual(
    billableTokens({ promptTokens: 1_000, cachedTokens: 0, cacheWriteTokens: 0, estTokens: 50 }),
    { input: 1_000, cached: 0, output: 50 },
  );
});

test("nothing is billed below zero, and cache writes are not billed twice", () => {
  assert.deepEqual(
    billableTokens({ promptTokens: 10, cachedTokens: 40, cacheWriteTokens: 5, estTokens: -1 }),
    { input: 0, cached: 10, output: 0 },
  );
  assert.deepEqual(
    billableTokens({ promptTokens: 1_000, cachedTokens: 600, cacheWriteTokens: 200, estTokens: 10 }),
    { input: 200, cached: 600, output: 10 },
  );
});

test("cost is tokens times the rate per million", () => {
  assert.equal(estimateCost({ input: 1_000_000, cached: 0, output: 0 }, { input: 2, cached: 0, output: 0 }), 2);
  assert.equal(estimateCost({ input: 0, cached: 1_000_000, output: 0 }, { input: 2, cached: 0.25, output: 0 }), 0.25);
  // 0.2042M x 1.2 + 2.3M x 0.3 + 0.0208M x 4.2 = 0.24504 + 0.69 + 0.08736.
  const usd = estimateCost({ input: 204_200, cached: 2_300_000, output: 20_800 }, catalog.models["auto/glm-5.4"]);
  assert.ok(usd > 1.022 && usd < 1.023, `got ${usd}`);
});

test("an unpriced model or an empty turn has no cost", () => {
  const tokens = { input: 100, cached: 0, output: 10 };
  assert.equal(costOf(tokens, null), null);
  assert.equal(costOf({ input: 0, cached: 0, output: 0 }, { input: 1, cached: 1, output: 1 }), null);
  assert.equal(costOf(tokens, { input: 1, cached: 0, output: 1 }), 0.00011);
});

test("fmtUsd keeps four decimals where a small turn is readable", () => {
  assert.equal(fmtUsd(null), "—");
  assert.equal(fmtUsd(Number.NaN), "—");
  assert.equal(fmtUsd(0), "$0.0000");
  assert.equal(fmtUsd(0.00001), "<$0.0001");
  assert.equal(fmtUsd(0.28441234), "$0.2844");
  assert.equal(fmtUsd(12.345678), "$12.3457");
  assert.equal(fmtUsd(284.4), "$284.40");
});
