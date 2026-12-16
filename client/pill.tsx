import { approx, fmtDuration, fmtPercent, fmtRate, fmtTokens } from "./format";
import { stringsFor, type Language } from "../shared/i18n";
import type { AgentSpeedStore } from "./store";
import type { TeamView } from "./team";

export const PILL_REFRESH_MS = 500;

/** Preference fields the pill reads, kept structural so pill logic stays
 * testable without pulling in the settings schema. */
export interface PillPreferences {
  liveWindowSec: number;
  numerator: "live" | "decode" | "turn";
  showIdlePills: boolean;
  tokenFormat: "compact" | "plain";
  showCacheInPill: boolean;
  maxPlausibleTokPerSec: number;
  /** Absent on a host that predates the setting: the pill then reads English. */
  language?: Language;
}

/** Minimal button registration contract, satisfied by `PluginButtonRegistration`. */
export interface PillRegistration {
  update(patch: PillView): void;
  remove(): void;
}

export interface PillView {
  label: string;
  icon: string;
  visible: boolean;
  title: string;
}

export function samePillView(a: PillView, b: PillView): boolean {
  return (
    a.label === b.label &&
    a.icon === b.icon &&
    a.visible === b.visible &&
    a.title === b.title
  );
}

export type PillBasis = "live" | "decode" | "turn";

/** Number the pill leads with, per the speed-basis preference, and the basis
 * that actually produced it — `live` only while a turn runs and a live rate
 * exists, since the preference falls back to the decode windows otherwise.
 * The popover marks that basis as the one on the pill, so the two never
 * disagree about what the reader is looking at.
 *
 * Rates above the plausibility limit are bookkeeping artifacts, not speed:
 * show nothing rather than a fabricated burst. */
export function headlineRate(
  store: AgentSpeedStore,
  prefs: PillPreferences,
  now: number,
): { rate: number | null; basis: PillBasis } {
  const summary = store.summary(now);
  const plausible = (rate: number | null): number | null =>
    rate !== null && rate > prefs.maxPlausibleTokPerSec ? null : rate;
  if (store.isRunning() && prefs.numerator === "live") {
    const live = store.liveTokPerSec(prefs.liveWindowSec, prefs.maxPlausibleTokPerSec);
    if (live !== null) return { rate: live, basis: "live" };
  }
  if (prefs.numerator === "turn") {
    const rate = plausible(summary.tokPerSecTurn ?? summary.tokPerSecDecode);
    return { rate, basis: summary.tokPerSecTurn == null || rate === null ? "decode" : "turn" };
  }
  return { rate: plausible(summary.tokPerSecDecode ?? summary.tokPerSecTurn), basis: "decode" };
}

export function computePillView(
  store: AgentSpeedStore,
  prefs: PillPreferences,
  now: number,
  team?: TeamView | null,
): PillView {
  const t = stringsFor(prefs.language);
  const state = store.state;
  const phase = state.phase;
  if (phase === "idle") {
    return {
      label: "\u2014 tok/s",
      icon: "Gauge",
      visible: prefs.showIdlePills,
      title: t.titleIdle,
    };
  }
  const summary = store.summary(now);
  const rate = headlineRate(store, prefs, now).rate;
  const isApprox = summary.approx;
  const rateText = rate === null ? "\u2014" : `${approx(fmtRate(rate), isApprox)} tok/s`;
  const running = phase === "running";
  const waiting = summary.waiting;
  // A tool call in flight is the other way a turn produces nothing: the rate
  // on screen is whatever was last decoded, not a live speed, so the pill says
  // so instead of looking like a model that slowed down.
  const tooling = summary.tooling;
  const teamRunning = team && phase === "running" && team.running > 0 ? team : null;
  // The composer track is narrow: the pill carries the decode rate plus the
  // turn's cache hit rate (when enabled) and the subagent count (when the work
  // is delegated); turn state (live vs waiting) is shown by the leading icon.
  // Tokens, prefill and wait time live in the popover; the full picture goes
  // into the accessible title.
  const labelParts: string[] = [rateText];
  if (prefs.showCacheInPill && summary.cacheHitRate !== null) {
    labelParts.push(`\u00b7 ${fmtPercent(summary.cacheHitRate)} ${t.cached}`);
  }
  if (teamRunning) labelParts.push(`\u00b7 ${teamRunning.running} ${t.sub}`);
  if (tooling) labelParts.push(`\u00b7 ${t.tool}`);
  if (phase === "failed") labelParts.push(`\u00b7 ${t.failed}`);
  if (phase === "canceled") labelParts.push(`\u00b7 ${t.canceled}`);
  const titleParts = [t.titleRate(rateText)];
  if (waiting) titleParts.push(t.waiting);
  if (tooling) titleParts.push(t.toolRunning);
  if (teamRunning) {
    // Keep the sheet title on one phone line: the short `N sub` form matches
    // the pill label; the full breakdown is in the popover body.
    titleParts.push(
      teamRunning.liveTokPerSec === null
        ? t.titleTeam(teamRunning.running)
        : t.titleTeamRate(
            teamRunning.running,
            approx(fmtRate(teamRunning.liveTokPerSec), teamRunning.approx),
          ),
    );
  }
  if (summary.estTokens > 0) {
    titleParts.push(t.titleTokens(approx(fmtTokens(summary.estTokens, prefs.tokenFormat), isApprox)));
  }
  if (summary.prefillMs !== null) titleParts.push(`TTFT ${fmtDuration(summary.prefillMs)}`);
  if (summary.cacheHitRate !== null) titleParts.push(t.titleCache(fmtPercent(summary.cacheHitRate)));
  return {
    label: labelParts.join(" "),
    icon: waiting || tooling ? "Pause" : running ? "Zap" : "Activity",
    visible: true,
    title: titleParts.join(" \u00b7 "),
  };
}

export interface PillRegistrationHandle {
  /** Re-evaluates the pill immediately (e.g. after a settings change) without
   * waiting for the next store event. Still a no-op when the view is unchanged. */
  refresh(): void;
  destroy(): void;
}

/**
 * Registers a composer pill for one agent and keeps its label fresh: redraws
 * on store changes (throttled), runs a slow heartbeat only while a turn is
 * running, and skips `registration.update()` whenever the rendered fields are
 * unchanged so idle agents do not churn the host button store.
 */
export function bindPill(
  register: (initial: PillView) => PillRegistration,
  store: AgentSpeedStore,
  getPrefs: () => PillPreferences,
  now: () => number,
  getTeam?: () => TeamView | null,
): PillRegistrationHandle {
  const view = (t: number) =>
    computePillView(store, getPrefs(), t, store.isRunning() && getTeam ? getTeam() : null);
  const first = view(now());
  const registration = register(first);
  let lastView: PillView = first;
  let lastPaint = Number.NEGATIVE_INFINITY;
  let pendingTimer: ReturnType<typeof setTimeout> | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  let wasRunning = store.isRunning();
  let destroyed = false;

  const stopHeartbeat = () => {
    if (heartbeat !== null) {
      clearInterval(heartbeat);
      heartbeat = null;
    }
  };

  const syncHeartbeat = () => {
    if (destroyed) return;
    if (store.isRunning()) {
      if (heartbeat === null) {
        heartbeat = setInterval(() => {
          if (destroyed || !store.isRunning()) {
            stopHeartbeat();
            return;
          }
          paint(false);
        }, PILL_REFRESH_MS);
      }
    } else {
      stopHeartbeat();
    }
  };

  const paint = (force: boolean) => {
    if (destroyed) return;
    const t = now();
    if (!force && t - lastPaint < PILL_REFRESH_MS) {
      if (pendingTimer === null) {
        pendingTimer = setTimeout(() => {
          pendingTimer = null;
          paint(true);
        }, PILL_REFRESH_MS);
      }
      return;
    }
    if (pendingTimer !== null) {
      clearTimeout(pendingTimer);
      pendingTimer = null;
    }
    lastPaint = t;
    const viewNow = view(t);
    if (samePillView(lastView, viewNow)) return;
    lastView = viewNow;
    registration.update({
      label: viewNow.label,
      icon: viewNow.icon,
      visible: viewNow.visible,
      title: viewNow.title,
    });
  };

  const unsubscribe = store.subscribe(() => {
    const running = store.isRunning();
    const phaseChanged = running !== wasRunning;
    wasRunning = running;
    syncHeartbeat();
    // Flush phase transitions (start/end) immediately so a finished turn never
    // lingers with a running icon or a dangling throttle timer.
    paint(phaseChanged);
  });
  syncHeartbeat();

  return {
    refresh() {
      if (destroyed) return;
      wasRunning = store.isRunning();
      syncHeartbeat();
      paint(true);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      unsubscribe();
      if (pendingTimer !== null) {
        clearTimeout(pendingTimer);
        pendingTimer = null;
      }
      stopHeartbeat();
      registration.remove();
    },
  };
}
