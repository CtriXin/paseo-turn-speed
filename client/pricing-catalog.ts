import { pricingCatalogRpc, type PricingSnapshot } from "../shared/cost";
import { EMPTY_CATALOG, resolveRate, type PricingCatalog, type RateMatch } from "../shared/pricing";

/** The price list on the client: fetched from the plugin server, held in one
 * object, and handed to the popover through an external store so a refresh
 * repaints an open popover. A closure factory, like the other stores, so the
 * client bundle stays free of classes. */

export interface PricingCatalogDeps {
  /** Ask the server for the catalog; null when the call failed. */
  fetch(): Promise<PricingSnapshot | null>;
}

export interface PricingStore {
  /** The catalog as last fetched, or null before the first answer. */
  get(): PricingCatalog | null;
  subscribe(listener: () => void): () => void;
  /** Fetch unless a fetch is already in flight. Resolve when it has landed
   * or failed; a failure keeps the catalog there already was. */
  refresh(): Promise<void>;
}

/** A catalog with nothing in it: the rate of every model is "not priced". */
export function emptyCatalog(): PricingCatalog {
  return EMPTY_CATALOG;
}

export function createPricingCatalog(deps: PricingCatalogDeps): PricingStore {
  let current: PricingCatalog | null = null;
  const listeners = new Set<() => void>();
  let inflight: Promise<void> | null = null;

  const emit = (): void => {
    for (const listener of listeners) {
      try {
        listener();
      } catch {
        // A render failure must not break the refresh.
      }
    }
  };

  return {
    get() {
      return current;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    refresh() {
      if (inflight) return inflight;
      inflight = deps
        .fetch()
        .then((snapshot) => {
          if (!snapshot) return;
          current = {
            models: snapshot.models ?? {},
            defaultRate: snapshot.defaultRate ?? null,
            overrides: snapshot.overrides ?? {},
          };
          emit();
        })
        .catch(() => undefined)
        .finally(() => {
          inflight = null;
        });
      return inflight;
    },
  };
}

/** The rate a turn is estimated at, or null when nothing prices the model. */
export function rateForTurn(
  model: string | null,
  catalog: PricingCatalog | null,
): RateMatch {
  return resolveRate(model, catalog ?? EMPTY_CATALOG);
}
