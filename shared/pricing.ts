/** Cost estimation: a price list, and the tokens a turn bills for.
 *
 * Paseo reports a cost only for models whose provider publishes a price;
 * everything behind a custom endpoint reads as no cost at all. This module
 * prices such models from a list of rates per million tokens, so the popover
 * can show what a turn roughly cost. The figure is an estimate by
 * construction (the rate is a list price, and tokens without provider usage
 * are character estimates), so it always carries the `≈` sign. */

/** Price per million tokens, in the unit the price list is quoted in. */
export interface Rate {
  input: number;
  cached: number;
  output: number;
}

/** Where the rates come from, cheapest authority last. */
export interface PricingCatalog {
  /** Rates read from the price source, by model id as that source spells it. */
  models: Readonly<Record<string, Rate>>;
  /** Rate for models the source does not list; null leaves them unpriced. */
  defaultRate: Rate | null;
  /** Hand-set rates; they win over the source for the same model. */
  overrides: Readonly<Record<string, Rate>>;
}

/** A catalog with nothing in it: the rate of every model is "not priced". */
export const EMPTY_CATALOG: PricingCatalog = Object.freeze({
  models: Object.freeze({}),
  defaultRate: null,
  overrides: Object.freeze({}),
});

/** The tokens of one turn, split by what they cost. */
export interface BillableTokens {
  /** Prompt tokens the model had to compute: the whole prompt minus the
   * share served from the cache minus the share written into it. */
  input: number;
  /** Prompt tokens served from the provider's cache. */
  cached: number;
  output: number;
}

/** The summary fields `billableTokens` reads, so the function does not pull
 * in the meter. */
export interface PromptAccounting {
  promptTokens: number;
  cachedTokens: number;
  cacheWriteTokens: number;
  estTokens: number;
}

function isPositive(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/** A rate with at least one priced side; null for a blank or free entry. */
export function toRate(value: unknown): Rate | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  const rate: Rate = {
    input: isPositive(record.input) ? record.input : 0,
    cached: isPositive(record.cached) ? record.cached : 0,
    output: isPositive(record.output) ? record.output : 0,
  };
  return rate.input > 0 || rate.output > 0 ? rate : null;
}

/** `custom:local/auto/glm` and `local/auto/glm` name the same model. */
export function normalizeModelId(model: string): string {
  return model.trim().replace(/^custom:/, "");
}

function lastSegment(id: string): string {
  const cut = id.lastIndexOf("/");
  return cut === -1 ? id : id.slice(cut + 1);
}

export type RateMatch =
  | { rate: Rate; key: string; via: "exact" | "suffix" | "segment" }
  | { rate: Rate; key: null; via: "default" }
  | { rate: null; key: null; via: "none" };

/** Find `id` in one table. Exact first, then `id` ending in the table's key
 * (a provider prefix tells the same model apart), then a shared last segment
 * (`glm-5.4` is `glm-5.4` however it is addressed). Longer keys win ties, so
 * `a/b/model-v2` is not mistaken for `model`. */
function lookup(table: Readonly<Record<string, Rate>>, id: string): RateMatch | null {
  if (Object.prototype.hasOwnProperty.call(table, id)) {
    return { rate: table[id], key: id, via: "exact" };
  }
  let suffix: RateMatch | null = null;
  let segment: RateMatch | null = null;
  const tail = lastSegment(id);
  for (const [key, rate] of Object.entries(table)) {
    if (id.endsWith(`/${key}`) && (suffix === null || key.length > suffix.key.length)) {
      suffix = { rate, key, via: "suffix" };
    } else if (tail.length > 0 && lastSegment(key) === tail && (segment === null || key.length > segment.key.length)) {
      segment = { rate, key, via: "segment" };
    }
  }
  return suffix ?? segment;
}

/** The rate for a model, or null when nothing in the catalog prices it. */
export function resolveRate(
  model: string | null | undefined,
  catalog: PricingCatalog,
): RateMatch {
  if (model && model.trim()) {
    const id = normalizeModelId(model);
    const override = lookup(catalog.overrides, id);
    if (override) return override;
    const listed = lookup(catalog.models, id);
    if (listed) return listed;
  }
  return catalog.defaultRate
    ? { rate: catalog.defaultRate, key: null, via: "default" }
    : { rate: null, key: null, via: "none" };
}

/** Split a turn's tokens into what they cost.
 *
 * `promptTokens` is the whole prompt however the provider counts its cache
 * reads, so subtracting the cached share gives the computed share for both
 * shapes: with separate counters `prompt = input + reads` and the reads go,
 * with the reads folded in `prompt = input` and they go just the same. */
export function billableTokens(accounting: PromptAccounting): BillableTokens {
  const cached = Math.max(0, Math.min(accounting.cachedTokens, accounting.promptTokens));
  const writes = Math.max(0, accounting.cacheWriteTokens);
  const input = Math.max(0, accounting.promptTokens - cached - writes);
  return { input, cached, output: Math.max(0, accounting.estTokens) };
}

/** Cost of a token split at a rate, in the rate's unit. */
export function estimateCost(tokens: BillableTokens, rate: Rate): number {
  return (tokens.input * rate.input + tokens.cached * rate.cached + tokens.output * rate.output) / 1_000_000;
}

/** Cost at a rate, or null when the model is unpriced or used nothing. */
export function costOf(tokens: BillableTokens, rate: Rate | null): number | null {
  if (rate === null) return null;
  const total = tokens.input + tokens.cached + tokens.output;
  return total > 0 ? estimateCost(tokens, rate) : null;
}

/** `$0.2844`, the four decimals the smallest turns need to read as anything
 * but zero. Above a hundred two are enough; below a ten-thousandth the figure
 * is noise, and printing it as a floor says so. */
export function fmtUsd(usd: number | null): string {
  if (usd === null || !Number.isFinite(usd) || usd < 0) return "\u2014";
  if (usd === 0) return "$0.0000";
  if (usd < 0.0001) return "<$0.0001";
  if (usd >= 100) return `$${usd.toFixed(2)}`;
  return `$${usd.toFixed(4)}`;
}
