import * as React from "react";

/**
 * Stand-ins for the two host modules the popover imports: `useSettings`, and
 * `useRpc` over the settings read/write contracts. The write path behaves like
 * the real one on the two points that matter to the popover: a write against a
 * stale revision is a conflict, and every call takes a round trip.
 *
 * Every popover in the page shares `prefsStore`, as every agent on a host
 * shares one settings document.
 */

export const prefsStore = {
  revision: 1,
  values: {} as Record<string, unknown>,
  writes: [] as Array<{ revision: string; values: Record<string, unknown>; outcome: string }>,
};

/** Round trip of one settings call, in milliseconds. Raise it to make a tap
 * that waits for the save visible as a delay. */
export const roundTripMs = 150;

export function useSettings(definition: { schema: { parse(value: unknown): unknown } }) {
  const [values, setValues] = React.useState(() => definition.schema.parse({}));
  return {
    status: "ready",
    values,
    revision: "1",
    error: null,
    saveError: null,
    reload: async () => undefined,
    save: async (next: unknown) => {
      setValues(next);
      return true;
    },
  };
}

export function useRpc(contract: { name: string }) {
  return async (input: unknown): Promise<unknown> => {
    await new Promise((resolve) => setTimeout(resolve, roundTripMs));
    if (contract.name.endsWith(".read")) {
      return { status: "ready", revision: String(prefsStore.revision), values: prefsStore.values };
    }
    if (contract.name.endsWith(".write")) {
      const { revision, values } = input as { revision: string; values: Record<string, unknown> };
      if (revision !== String(prefsStore.revision)) {
        prefsStore.writes.push({ revision, values, outcome: "conflict" });
        return { status: "conflict", error: "revision moved" };
      }
      prefsStore.revision += 1;
      prefsStore.values = values;
      prefsStore.writes.push({ revision, values, outcome: "saved" });
      return { status: "saved", revision: String(prefsStore.revision), values };
    }
    return null;
  };
}
