import assert from "node:assert/strict";
import test from "node:test";
import { ratesFromPiModels } from "../shared/pi-pricing";

test("every priced model of every provider is read, with cacheRead as the cached rate", () => {
  const rates = ratesFromPiModels(
    JSON.stringify({
      providers: {
        local: {
          models: [
            { id: "auto/glm-5.4", cost: { input: 1.2, output: 4.2, cacheRead: 0.3, cacheWrite: 0 } },
            { id: "auto/k9-pro", cost: { input: 2.5, output: 10, cacheRead: 0.5, cacheWrite: 0 } },
          ],
        },
      },
    }),
  );
  assert.deepEqual(Object.keys(rates).sort(), ["auto/glm-5.4", "auto/k9-pro"]);
  assert.deepEqual(rates["auto/glm-5.4"], { input: 1.2, cached: 0.3, output: 4.2 });
});

test("a provider may list its models by id instead of as an array", () => {
  const rates = ratesFromPiModels(
    JSON.stringify({ providers: { local: { models: { "tiny": { id: "tiny", cost: { input: 0.1, output: 0.4 } } } } } }),
  );
  assert.deepEqual(rates, { "tiny": { input: 0.1, cached: 0, output: 0.4 } });
});

test("a model with no cost, or priced at zero on every side, is left out", () => {
  const rates = ratesFromPiModels(
    JSON.stringify({
      providers: {
        a: {
          models: [
            { id: "no-cost" },
            { id: "all-zero", cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } },
            { id: "", cost: { input: 1, output: 1 } },
            { cost: { input: 1, output: 1 } },
            { id: "priced", cost: { input: 3, output: -5, cacheRead: "x" } },
          ],
        },
      },
    }),
  );
  assert.deepEqual(rates, { priced: { input: 3, cached: 0, output: 0 } });
});

test("a damaged or unexpected file prices nothing", () => {
  assert.deepEqual(ratesFromPiModels("{not json"), {});
  assert.deepEqual(ratesFromPiModels("[]"), {});
  assert.deepEqual(ratesFromPiModels(JSON.stringify({ models: [] })), {});
});

test("the file's last word wins for a model named twice", () => {
  const rates = ratesFromPiModels(
    JSON.stringify({
      providers: {
        a: { models: [{ id: "auto/x", cost: { input: 1, output: 1 } }] },
        b: { models: [{ id: "auto/x", cost: { input: 2, output: 2 } }] },
      },
    }),
  );
  assert.deepEqual(rates["auto/x"], { input: 2, cached: 0, output: 2 });
});
