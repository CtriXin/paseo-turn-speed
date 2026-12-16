import type { Rate } from "./pricing";

/** Read the rates out of a pi-coding-agent `models.json`.
 *
 * Pi keeps, for every model of every provider it is configured with, a
 * `cost` of `{ input, output, cacheRead, cacheWrite }` per million tokens.
 * A machine that runs pi already has the price list its owner trusts, so the
 * plugin reads it instead of asking for the same numbers twice. A model with
 * no `cost`, or one priced at zero on every side, is left out: zero here
 * means "not filled in", and a free-looking turn is worse than an unpriced
 * one. */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function positive(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
}

/** The models of one provider, whether pi lists them as an array or by id. */
function modelsOf(provider: unknown): unknown[] {
  if (!isRecord(provider)) return [];
  const models = provider.models;
  if (Array.isArray(models)) return models;
  return isRecord(models) ? Object.values(models) : [];
}

/** Model id -> rate, for every model the file prices. A later entry for the
 * same id replaces an earlier one, so the file's last word wins. */
export function ratesFromPiModels(text: string): Record<string, Rate> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return {};
  }
  if (!isRecord(parsed) || !isRecord(parsed.providers)) return {};
  const rates: Record<string, Rate> = {};
  for (const provider of Object.values(parsed.providers)) {
    for (const model of modelsOf(provider)) {
      if (!isRecord(model) || typeof model.id !== "string" || !model.id.trim()) continue;
      const cost = isRecord(model.cost) ? model.cost : null;
      if (!cost) continue;
      const rate: Rate = {
        input: positive(cost.input),
        cached: positive(cost.cacheRead),
        output: positive(cost.output),
      };
      if (rate.input > 0 || rate.output > 0) rates[model.id] = rate;
    }
  }
  return rates;
}
