/**
 * The popover preview page: the real `makeSpeedDetails` rendered by
 * react-native-web against the pretend agents in `./scenes`, each one inside
 * a card capped at 60vh the way Paseo caps its popover.
 *
 *   node scripts/preview/build.mjs        → scripts/preview/dist/index.html
 *
 * Open the page over http (a file:// load of the inlined bundle times out in
 * ego). `?solo=1` leaves one folded popover and its pill, with unique control
 * names, for a tap test; see README.md next to this file.
 */

import * as React from "react";
import { createRoot } from "react-dom/client";
import { Text, View } from "react-native";
import { makeSpeedDetails } from "../../client/details";
import { computePillView, type PillPreferences } from "../../client/pill";
import { createPricingCatalog } from "../../client/pricing-catalog";
import { createSessionLedger } from "../../client/session";
import type { AgentSpeedStore } from "../../client/store";
import type { TeamView } from "../../client/team";
import { preferences, type Preferences } from "../../shared/preferences";
import type { SessionTotals } from "../../shared/totals";
import { ESTIMATE_ONLY, PRICED, estimated, idle, running, session, snapshot, teamView, used } from "./scenes";
import { prefsStore } from "./mock-client";

type Theme = NonNullable<Parameters<ReturnType<typeof makeSpeedDetails>>[0]["theme"]>;

const light: Theme = {
  colors: {
    surface0: "#ffffff",
    surface1: "#ffffff",
    surface2: "#eef0f3",
    border: "#e3e6ea",
    foreground: "#1f2328",
    foregroundMuted: "#6b7280",
    accent: "#2563eb",
    accentForeground: "#ffffff",
    statusSuccess: "#16a34a",
    statusWarning: "#d97706",
    statusDanger: "#dc2626",
  },
} as Theme;

const dark: Theme = {
  colors: { ...light.colors, surface0: "#1a1b1e", surface1: "#202226", surface2: "#2c2f35", border: "#33363d", foreground: "#e6e8eb", foregroundMuted: "#9aa0a8", accent: "#5b8def", accentForeground: "#0b0d10", statusSuccess: "#3fb950", statusWarning: "#d29922", statusDanger: "#f85149" },
} as Theme;

const base: Preferences = preferences.schema.parse({});
const defaults: PillPreferences = { ...base, showCacheInPill: true };
const pricing = createPricingCatalog({ fetch: async () => snapshot });

const card = { width: 340, borderRadius: 10, boxShadow: "0 8px 24px rgba(0,0,0,.12)", overflow: "hidden", background: "#ffffff", maxHeight: "60vh" } as never;
const cardDark = { ...card, background: "#202226", boxShadow: "0 8px 24px rgba(0,0,0,.4)" } as never;
const caption = { fontSize: 12, lineHeight: 16, color: "#6b7280", paddingBottom: 6 } as never;

function Pill({ label, title, dark: isDark = false }: { label: string; title: string; dark?: boolean }) {
  return (
    <View
      accessibilityRole="button"
      title={title}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: isDark ? "#33363d" : "#e3e6ea", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, alignSelf: "flex-start" }}
    >
      <Text style={{ fontSize: 12, color: isDark ? "#9aa0a8" : "#6b7280" }}>⌁</Text>
      <Text style={{ fontSize: 12, color: isDark ? "#e6e8eb" : "#1f2328", fontVariant: ["tabular-nums"] }}>{label}</Text>
    </View>
  );
}

function Popover({
  store,
  totals,
  team,
  isDark = false,
  unfolded = false,
}: {
  store: AgentSpeedStore;
  totals: SessionTotals | null;
  team?: TeamView | null;
  isDark?: boolean;
  /** The state the popover opens in: the `detail` preference as last left. */
  unfolded?: boolean;
}) {
  // The popover and the pill share one copy of the preferences that is
  // refetched after a save, 300 ms of round trip later: the conditions under
  // which a tap once looked like it did nothing. The component identity is
  // stable, so the copy is read through a ref.
  const ledger = React.useMemo(() => createSessionLedger({ flush: async () => true, flushMs: 1e9 }), []);
  const seeds = React.useRef(new Set<SessionTotals>());
  if (totals && !seeds.current.has(totals)) {
    seeds.current.add(totals);
    ledger.record("agent-preview", `seed-${seeds.current.size}`, { input: totals.input, cached: totals.cached, output: totals.output });
  }
  const [current, setCurrent] = React.useState<Preferences>({ ...base, detail: unfolded ? "full" : "simple" });
  const currentRef = React.useRef(current);
  currentRef.current = current;
  const Component = React.useMemo(
    () =>
      makeSpeedDetails(
        store,
        () => currentRef.current,
        () => 3.6,
        async () => {
          await new Promise((resolve) => setTimeout(resolve, 300));
          setCurrent({ ...(prefsStore.values as Preferences) });
        },
        () => team ?? null,
        {
          getTotals: () => ledger.get("agent-preview"),
          subscribeTotals: (listener) => ledger.subscribe(listener),
          pricing,
        },
      ),
    // The stores and the team view are fixed objects from `./scenes`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store, team],
  );
  return <Component theme={isDark ? dark : light} host={{ id: "h", label: "preview" }} layout={{ compact: false, platform: "web" }} context="agent" workspaceId="w" agentId="a" close={() => undefined} />;
}

const pillA = computePillView(used, defaults, Date.now());
const pillC = computePillView(running, defaults, Date.now());

function App() {
  const solo = new URLSearchParams(location.search).has("solo");
  if (solo) {
    return (
      <View style={{ gap: 6 }}>
        <Pill label={pillA.label} title={pillA.title} />
        <View style={card}><Popover store={used} totals={session} /></View>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 28, alignItems: "flex-start" }}>
      <View style={{ gap: 6 }}>
        <Text style={caption}>A · finished · folded</Text>
        <Pill label={pillA.label} title={pillA.title} />
        <View style={card}><Popover store={used} totals={session} /></View>
      </View>
      <View style={{ gap: 6 }}>
        <Text style={caption}>B · {ESTIMATE_ONLY} · estimate only · folded</Text>
        <View style={card}><Popover store={estimated} totals={null} /></View>
      </View>
      <View style={{ gap: 6 }}>
        <Text style={caption}>C · running, in a tool call, one subagent · folded</Text>
        <Pill label={pillC.label} title={pillC.title} />
        <View style={card}><Popover store={running} totals={session} team={teamView} /></View>
      </View>
      <View style={{ gap: 6 }}>
        <Text style={caption}>D · idle, no turn observed</Text>
        <View style={card}><Popover store={idle} totals={null} /></View>
      </View>
      <View style={{ gap: 6 }}>
        <Text style={caption}>A′ · finished · unfolded (card capped like the host)</Text>
        <View style={card}><Popover store={used} totals={session} unfolded /></View>
      </View>
      <View style={{ gap: 6 }}>
        <Text style={caption}>C′ · running · unfolded · dark</Text>
        <View style={cardDark}><Popover store={running} totals={session} team={teamView} isDark unfolded /></View>
      </View>
    </View>
  );
}

void PRICED;
void pricing.refresh().then(() => createRoot(document.getElementById("root") as HTMLElement).render(<App />));
