import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { meterState, preferences } from "./shared/preferences";
import { pricing, pricingCatalogRpc, sessionTotals, type PricingSnapshot } from "./shared/cost";
import { ratesFromPiModels } from "./shared/pi-pricing";
import type { Rate } from "./shared/pricing";

/** Where pi keeps the models and their costs, unless the setting says
 * otherwise. A machine that runs pi already has a price list there. */
function defaultSourcePath(): string {
  const dir = process.env.PI_AGENT_DIR;
  return join(dir && dir.trim() ? dir : join(homedir(), ".pi", "agent"), "models.json");
}

function message(error: unknown): string {
  const code = (error as NodeJS.ErrnoException)?.code;
  if (code === "ENOENT") return "file not found";
  return error instanceof Error ? error.message : String(error);
}

/** The rates in the file, or the reason the file could not be read. A
 * missing or damaged file prices nothing; it never fails the catalog, so the
 * popover keeps its other numbers and the settings screen can say why. */
async function readRates(path: string): Promise<{ models: Record<string, Rate>; error: string | null }> {
  try {
    return { models: ratesFromPiModels(await readFile(path, "utf8")), error: null };
  } catch (error) {
    return { models: {}, error: message(error) };
  }
}

export default function contribute(server: PluginServerContext) {
  const pricingSettings = server.registerSettings(pricing);
  server.registerSettings(sessionTotals);
  server.registerSettings(preferences);
  server.registerSettings(meterState);

  // Read on every call rather than cached: the file is a few kilobytes, the
  // client asks once per load and after a settings save, and a price list
  // edited while Paseo runs should show up on the next look.
  server.handle(pricingCatalogRpc, async (): Promise<PricingSnapshot> => {
    const state = await pricingSettings.read();
    const doc = state.status === "ready" ? state.values : pricing.schema.parse({});
    const path = doc.sourcePath ?? defaultSourcePath();
    const read = await readRates(path);
    return {
      source: path,
      error: read.error,
      models: read.models,
      defaultRate: doc.defaultRate,
      overrides: doc.overrides,
    };
  });
  return () => {};
}
