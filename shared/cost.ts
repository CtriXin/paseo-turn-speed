import { defineRpc, defineSettings } from "@getpaseo/plugin";
import { z } from "zod";
import type { BillableTokens } from "./pricing";
import { emptyTotals } from "./totals";

/** Host-scoped documents and the RPC that carry the cost estimate. */

const rateSchema = z.object({
  input: z.number().min(0),
  cached: z.number().min(0),
  output: z.number().min(0),
});

/** One agent's entry, as stored; the defaults let an entry written before a
 * field existed still read. */
const totalsSchema = z.object({
  input: z.number().min(0),
  cached: z.number().min(0),
  output: z.number().min(0),
  turns: z.number().int().min(0),
  lastEndedAt: z.number().int(),
});

export { emptyTotals };

/** The price list the popover estimates a turn's cost with. */
export const pricing = defineSettings({
  id: "pricing",
  scope: "host",
  version: 1,
  schema: z.object({
    /** Where to read rates from; null is pi's `models.json` in the home
     * directory, and a path that cannot be read prices nothing. */
    sourcePath: z.string().nullable().default(null),
    /** Applied to every model the source does not list. */
    defaultRate: rateSchema.nullable().default(null),
    /** Per model, by the id the popover shows; these win over the source. */
    overrides: z.record(z.string(), rateSchema).default({}),
  }),
});

export type PricingDoc = z.output<typeof pricing.schema>;

export const DEFAULT_PRICING: PricingDoc = pricing.schema.parse({});

/** What each agent has used since the plugin started counting it, one entry
 * per agent id. The daemon keeps only an agent's latest usage figure, so
 * without this the session total reset with every reload. */
export const sessionTotals = defineSettings({
  id: "session-totals",
  scope: "host",
  version: 1,
  schema: z.object({
    agents: z.record(z.string(), totalsSchema).default({}),
  }),
});

export type SessionTotalsDoc = z.output<typeof sessionTotals.schema>;

/** The catalog the client estimates with: the source's rates and the two
 * settings that override them. */
export const pricingCatalogRpc = defineRpc({
  name: "pricing.catalog",
  input: z.object({}),
  output: z.object({
    /** The file that was read for rates, whether or not it could be. */
    source: z.string(),
    /** Why the source, when set, could not be read. */
    error: z.string().nullable(),
    models: z.record(z.string(), rateSchema),
    defaultRate: rateSchema.nullable(),
    overrides: z.record(z.string(), rateSchema),
  }),
});

export type PricingSnapshot = z.output<typeof pricingCatalogRpc.output>;
