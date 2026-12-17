import type { ComponentType } from "react";
import { useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from "react";
import { ScrollView, Text, useWindowDimensions, View } from "react-native";
import type { PluginButtonContentProps } from "@getpaseo/plugin/client";
import { useRpc, useSettings } from "@getpaseo/plugin/client";
import { settingsRpc } from "@getpaseo/plugin";
import {
  approx,
  fmtDuration,
  fmtPercent,
  fmtPromptTokPerSec,
  fmtTokPerSec,
  fmtTokens,
  prefillVerdictText,
} from "./format";
import { buildStyles, type PopoverStyles } from "./details-styles";
import { costRows } from "./cost-rows";
import { TokenMix, type MixPart } from "./token-mix";
import { Hint, MoreButton, RatePicker, Row, type RateOption } from "./details-controls";
import { savePreferences } from "./prefs-save";
import { headlineRate, type PillBasis } from "./pill";
import { prefillReport } from "./meter";
import type { AgentSpeedStore } from "./store";
import { EMPTY_TEAM, type TeamView } from "./team";
import { auditTurn, encodeTrace, exportTrace as buildTraceExport, formatTrace } from "./trace";
import { DiagnosticsBlock } from "./details-diagnostics";
import { preferences, type Preferences } from "../shared/preferences";
import { stringsFor } from "../shared/i18n";
import type { SessionTotals } from "../shared/totals";
import { billableTokens } from "../shared/pricing";
import type { PricingStore } from "./pricing-catalog";

type Styles = PopoverStyles;

/** What the popover reads beyond the meter: the agent's session total, and
 * the price list for the cost estimate. Every member is optional, so a caller
 * that passes none gets the popover without those rows. */
export interface SpeedDetailsExtras {
  getTotals?(): SessionTotals | null;
  subscribeTotals?(listener: () => void): () => void;
  pricing?: PricingStore;
}

const NO_SUBSCRIBE = (): (() => void) => () => undefined;
const NO_TOTALS = (): null => null;

/**
 * Builds the popover body for one agent's pill. The returned component is a
 * stable identity so updating the pill never closes an open popover.
 */
export function makeSpeedDetails(
  store: AgentSpeedStore,
  getPrefs: () => Preferences,
  charsPerToken: () => number,
  onPrefsSaved: () => void | Promise<void>,
  getTeamView: () => TeamView | null = () => null,
  extras: SpeedDetailsExtras = {},
): ComponentType<PluginButtonContentProps> {
  const subscribeTotals = extras.subscribeTotals ?? NO_SUBSCRIBE;
  const getTotals = extras.getTotals ?? NO_TOTALS;
  const pricing = extras.pricing ?? null;
  const subscribePricing = pricing ? pricing.subscribe : NO_SUBSCRIBE;
  const getPricing = pricing ? () => pricing.get() : (): null => null;
  return function SpeedDetails({ theme, layout }: PluginButtonContentProps) {
    useSyncExternalStore(store.subscribe, store.getSnapshot);
    const totals = useSyncExternalStore(subscribeTotals, getTotals);
    const catalog = useSyncExternalStore(subscribePricing, getPricing);
    const settings = useSettings(preferences);
    const readPrefs = useRpc(settingsRpc(preferences.id).read);
    const writePrefs = useRpc(settingsRpc(preferences.id).write);
    const styles = useMemo(() => buildStyles(theme, layout.compact), [theme, layout.compact]);
    // A tap must show at once. The popover and the pill share one copy of
    // the preferences that is refetched after a save, so a render that waits
    // for that round trip still shows the old value and the tap looks like
    // it did nothing: every control here then took two. The picked value is
    // drawn now, written behind it, and handed over once the copy is current.
    const [picked, setPicked] = useState<Preferences | null>(null);
    const prefs = picked ?? getPrefs();
    const commits = useRef(0);
    const commit = (next: Preferences): void => {
      const commitId = (commits.current += 1);
      setPicked(next);
      void savePreferences({ read: readPrefs, write: writePrefs }, next)
        // Whichever way the write went, the copy behind is the truth once
        // this resolves: the new value, or the old one to fall back to.
        .then(() => onPrefsSaved())
        .catch(() => undefined)
        .finally(() => {
          // Only the latest tap hands over. Two taps close together cross on
          // the wire: the first one's refetch can land before the second one's
          // write, and handing over then pulled the view back to a copy that
          // predates the second tap — the popover blinked.
          if (commitId === commits.current) setPicked(null);
        });
    };
    const t = stringsFor(prefs.language);
    // Folded shows what a person scans — the rates, the cost, the token
    // mix, and what the turn is doing right now. Everything else waits
    // behind the More row, which writes this same preference.
    const expanded = prefs.detail === "full";
    const now = Date.now();
    const state = store.state;
    const summary = store.summary(now);
    const team = getTeamView() ?? EMPTY_TEAM;
    // Children emit on their own stores; while any runs, a slow tick keeps
    // their numbers moving between the parent's own repaints.
    const [, tick] = useReducer((n: number) => n + 1, 0);
    const teamActive = team.running > 0;
    useEffect(() => {
      if (!teamActive) return undefined;
      const timer = setInterval(() => tick(), 500);
      return () => clearInterval(timer);
    }, [teamActive]);
    const cpt = charsPerToken();
    const running = state.phase === "running";
    const live = running ? store.liveTokPerSec(prefs.liveWindowSec, prefs.maxPlausibleTokPerSec) : null;
    // The headline is the pill's own number: the two change together when a
    // basis is picked below.
    const headline = headlineRate(store, prefs, now);
    const setBasis = (value: PillBasis): void => {
      if (settings.status !== "ready" || prefs.numerator === value) return;
      commit({ ...prefs, numerator: value });
    };
    // Prompt processing is the beta measurement (`promptSpeed`). Paseo reports
    // no provider-side prefill timing, so every window here is this plugin's
    // own clock. Off, the row is a duration plus what the cache served — and
    // that is a change for users who never open the beta, because the rate this
    // row used to print divided the whole prompt by TTFT: 75k tok/s on a turn
    // whose prompt the cache had already seen. On, `prefillReport` gives a rate
    // only to a window that is one model call reading one prompt.
    const prefill = prefs.promptSpeed
      ? prefillReport(
          state.steps,
          summary.prefillMs,
          prefs.cacheCounting,
          prefs.maxPlausiblePrefillTokPerSec,
        )
      : null;
    const firstWindow = prefill?.first ?? null;
    const cacheLoad = firstWindow?.cacheLoadTokPerSec != null ? firstWindow : null;
    const pooled = prefill?.pooledTokPerSec != null ? prefill : null;
    // One caveat covers every number in this group, so it is said once rather
    // than appended to each row that can barely fit its own value.
    const showPrefillHint = firstWindow !== null || pooled !== null;
    // Without a rate to show there is nothing to qualify: name the two halves
    // of the prompt and let the duration speak. This is also what a live turn
    // shows before the first call's usage has landed.
    const cacheDominant =
      summary.firstStepCachedTokens !== null &&
      (summary.firstStepPromptTokens ?? 0) <= summary.firstStepCachedTokens;
    const prefillValue =
      summary.prefillMs === null
        ? null
        : firstWindow
          ? prefillVerdictText(firstWindow, prefs.tokenFormat)
          : cacheDominant
            ? `${fmtTokens(summary.firstStepPromptTokens ?? 0, prefs.tokenFormat)} new + ${fmtTokens(
                summary.firstStepCachedTokens ?? 0,
                prefs.tokenFormat,
              )} cached \u00b7 ${fmtDuration(summary.prefillMs)}`
            : fmtDuration(summary.prefillMs);
    const noUsage = !state.sawUsage && state.phase !== "idle";
    // Diagnostics reads the meter's inputs, never its rates: the audit is the
    // only place where the plugin is allowed to doubt its own numbers.
    const trace = prefs.diagnostics ? store.usageTrace() : [];
    const audit = prefs.diagnostics ? auditTurn(state, summary, trace, live) : null;
    const traceLines = prefs.diagnostics ? formatTrace(trace, 12) : "";
    const shareTrace = (): void => {
      console.log(
        `turn-speed: trace ${encodeTrace(
          buildTraceExport({
            agentId: store.agentId,
            provider: store.provider,
            model: store.model,
            charsPerToken: cpt,
            state,
            summary,
            liveTokPerSec: live,
            trace,
            auditNotes: audit ? audit.notes : [],
            exportedAt: now,
          }),
        )}`,
      );
    };

    // What the turn roughly cost, and what the agent has used so far.
    const cost = costRows(summary, store.model, totals, catalog, t);
    // The mix counts the same three shares as the cost, so the bar and the
    // figure above it never disagree; a share with nothing in it gets no line.
    const turnTokens = billableTokens(summary);
    const mixParts: MixPart[] = (["input", "cached", "output"] as const)
      .filter((key) => turnTokens[key] > 0)
      .map((key) => ({
        key,
        tokens: turnTokens[key],
        color:
          key === "input" ? theme.colors.accent : key === "cached" ? theme.colors.statusSuccess : theme.colors.statusWarning,
        label: key === "input" ? t.newInput : key === "cached" ? t.cacheRead : t.output,
      }));
    const hasMix = mixParts.length > 0;
    const idle = state.phase === "idle";
    // Nothing observed yet: the rows behind More would all be empty.
    const nothingToUnfold = idle && !hasMix && cost.session === null;

    const model = store.model ?? store.provider ?? "";
    // Paseo caps the popover at 60% of the viewport (max-h-[60svh]) and cuts
    // off whatever does not fit. The header and the inset come out of that,
    // and the body scrolls inside the rest instead of losing its last rows —
    // which, unfolded, included the only row that folds it back.
    const { height: viewportHeight } = useWindowDimensions();
    // 88 is the header, the inset and the host's own chrome; 38 more when
    // unfolded, for the pinned toggle under the header.
    const pinnedToggle = expanded ? 38 : 0;
    const bodyMaxHeight = Math.max(160, Math.round(viewportHeight * 0.6) - 88 - pinnedToggle);
    const toggleDetail = (): void => {
      if (settings.status !== "ready") return;
      commit({ ...prefs, detail: expanded ? "simple" : "full" });
    };
    const headlineLabel =
      headline.basis === "live" ? t.basisLive : headline.basis === "turn" ? t.basisWhole : t.basisDecode;
    const rateOptions: RateOption[] = [
      // The live rate exists only while a turn runs; afterwards the row
      // would only ever print a dash.
      ...(running
        ? [
            {
              basis: "live" as const,
              label: t.liveRow(prefs.liveWindowSec),
              value: fmtTokPerSec(live, summary.approx),
              selected: headline.basis === "live",
              selectedNote: t.selectedNote,
            },
          ]
        : []),
      {
        basis: "decode",
        label: t.basisDecode,
        value: fmtTokPerSec(summary.tokPerSecDecode, summary.approx),
        selected: headline.basis === "decode",
        selectedNote: t.selectedNote,
      },
      {
        basis: "turn",
        label: t.basisWhole,
        value: fmtTokPerSec(summary.tokPerSecTurn, summary.approx),
        selected: headline.basis === "turn",
        selectedNote: t.selectedNote,
      },
    ];
    return (
      <View style={styles.wrap}>
        <View style={styles.header}>
          <Text style={styles.title}>
            {running ? (state.pausedAt !== null ? "\u23f8 " : "\u26a1 ") : ""}
            {fmtTokPerSec(headline.rate, summary.approx)} {headlineLabel}
          </Text>
          {model ? (
            <Text style={styles.model} numberOfLines={1} ellipsizeMode="middle">
              {model}
            </Text>
          ) : null}
        </View>
        {/* Unfolded, the way back is pinned here: whatever the window height,
            it is on screen without scrolling the list it opened. */}
        {expanded ? (
          <MoreButton theme={theme} expanded less={t.less} more={t.more} onPress={toggleDetail} />
        ) : null}
        <ScrollView style={{ maxHeight: bodyMaxHeight }} contentContainerStyle={{ gap: styles.wrap.gap }}>
        {settings.status === "ready" ? (
          <RatePicker theme={theme} title={t.rates} options={rateOptions} onSelect={setBasis} />
        ) : null}
        {cost.turnCost !== null ? (
          <Row styles={styles} label={t.thisTurn} value={cost.turnCost} strong />
        ) : null}
        {cost.session !== null ? <Row styles={styles} label={t.session} value={cost.session} /> : null}
        {hasMix ? (
          <View style={styles.group}>
            <View style={styles.mixHead}>
              <Text style={styles.mixTitle}>{t.tokenMix}</Text>
              {summary.cacheHitRate !== null ? (
                <Text style={styles.mixSide}>{`${t.cacheHit} ${fmtPercent(summary.cacheHitRate)}`}</Text>
              ) : null}
            </View>
            <TokenMix theme={theme} parts={mixParts} />
          </View>
        ) : idle && cost.session === null ? (
          <Hint styles={styles}>{t.noTurnYet}</Hint>
        ) : null}
        {/* What the turn is doing right now stays in the folded view: a tool
            run, a question, or work handed to subagents is why the rate is
            not moving. */}
        {summary.tooling ? <Row styles={styles} label={t.inATool} value={fmtDuration(summary.toolMs)} /> : null}
        {summary.waiting ? (
          <Row styles={styles} label={t.waitingForYou} value={fmtDuration(summary.userWaitMs)} />
        ) : null}
        {summary.delegated ? (
          <Row
            styles={styles}
            label={t.subagents}
            value={`${t.running(team.running)} \u00b7 ${fmtDuration(summary.delegatedMs)}`}
          />
        ) : null}
        {expanded ? null : nothingToUnfold ? null : (
          <MoreButton theme={theme} expanded={expanded} more={t.more} less={t.less} onPress={toggleDetail} />
        )}
        {expanded ? (
          <View style={styles.group}>
            {summary.prefillMs !== null ? (
              <Row
                styles={styles}
                label={prefs.promptSpeed ? t.prefillBeta : t.prefill}
                value={prefillValue ?? "\u2014"}
              />
            ) : null}
            {cacheLoad !== null ? (
              <Row
                styles={styles}
                label={t.cacheLoadBeta}
                value={`${fmtPromptTokPerSec(cacheLoad.cacheLoadTokPerSec, prefs.tokenFormat)} \u00b7 ${fmtTokens(
                  cacheLoad.cachedTokens,
                  prefs.tokenFormat,
                )} ${t.tok}`}
              />
            ) : null}
            {pooled !== null ? (
              <Row
                styles={styles}
                label={t.promptRateBeta}
                value={t.overWindows(fmtPromptTokPerSec(pooled.pooledTokPerSec, prefs.tokenFormat), pooled.samples)}
              />
            ) : null}
            {showPrefillHint ? <Hint styles={styles}>{t.prefillHint}</Hint> : null}
            {prefill?.shapeAssumed ? (
              // The one assumption the numerator rests on. A turn proves disjoint
              // counters and can never prove folded ones, so where the cache carried
              // the prompt this row divides the smaller of two possible numerators.
              <Hint styles={styles}>{t.shapeHint}</Hint>
            ) : null}
            {summary.thinkingTokens >= 10 ? (
              <Row
                styles={styles}
                label={t.thinking}
                value={`${approx(fmtTokens(summary.thinkingTokens, prefs.tokenFormat), true)} ${t.tok} ${t.thinkingNote}`}
              />
            ) : null}
            {summary.cacheHitRate !== null ? (
              <Row
                styles={styles}
                label={t.cacheHit}
                value={`${fmtPercent(summary.cacheHitRate)} \u00b7 ${t.cachedOf(
                  fmtTokens(summary.cachedTokens, prefs.tokenFormat),
                  fmtTokens(summary.promptTokens, prefs.tokenFormat),
                )}`}
              />
            ) : null}
            <Row
              styles={styles}
              label={t.steps}
              value={`${summary.steps}${summary.waitMs > 0 ? ` \u00b7 ${t.gaps} ${fmtDuration(summary.waitMs)}` : ""}`}
            />
            {/* Settled waits are history: they sit below the live state, and
                never repeat a row the folded view is already showing. */}
            {!summary.tooling && summary.toolMs > 0 ? (
              <Row styles={styles} label={t.toolTime} value={fmtDuration(summary.toolMs)} />
            ) : null}
            {!summary.waiting && summary.userWaitMs > 0 ? (
              <Row styles={styles} label={t.userWait} value={fmtDuration(summary.userWaitMs)} />
            ) : null}
            {!summary.delegated && (team.members.length > 0 || summary.delegatedMs > 0) ? (
              <Row styles={styles} label={t.delegated} value={fmtDuration(summary.delegatedMs)} />
            ) : null}
            {team.members.slice(0, 5).map((member) => (
              <Row
                key={member.id}
                styles={styles}
                label={member.title ?? member.id.slice(0, 8)}
                value={`${member.running ? fmtTokPerSec(member.liveTokPerSec, member.approx) : "\u2713"} \u00b7 ${approx(
                  fmtTokens(member.estTokens, prefs.tokenFormat),
                  member.approx,
                )} ${t.tok}`}
              />
            ))}
            {team.running > 0 && (team.liveTokPerSec !== null || team.estTokens > 0) ? (
              <Row
                styles={styles}
                label={t.team}
                value={`${fmtTokPerSec(team.liveTokPerSec, team.approx)} \u00b7 ${approx(
                  fmtTokens(team.estTokens, prefs.tokenFormat),
                  team.approx,
                )} ${t.tok}`}
              />
            ) : null}
            {summary.totalMs !== null ? (
              <Row styles={styles} label={t.turnTime} value={fmtDuration(summary.totalMs)} />
            ) : null}
            {state.ctxUsed !== null && state.ctxMax !== null ? (
              <Row
                styles={styles}
                label={t.context}
                value={`${fmtTokens(state.ctxUsed, prefs.tokenFormat)} / ${fmtTokens(state.ctxMax, prefs.tokenFormat)}`}
              />
            ) : null}
            {summary.partial && summary.observedMs !== null && summary.totalMs !== null ? (
              <Row
                styles={styles}
                label={t.observed}
                value={t.observedOf(fmtDuration(summary.observedMs), fmtDuration(summary.totalMs))}
              />
            ) : null}
            {summary.partial ? <Hint styles={styles}>{t.partialHint}</Hint> : null}
            {noUsage ? (
              <Hint styles={styles} quiet>{store.everSawUsage ? t.noUsageCall : t.noUsageEver}</Hint>
            ) : null}
          </View>
        ) : null}
        {expanded ? (
          <MoreButton theme={theme} expanded less={t.less} more={t.more} onPress={toggleDetail} />
        ) : null}
        </ScrollView>
        {audit ? (
          <DiagnosticsBlock
            theme={theme}
            styles={styles}
            audit={audit}
            traceLines={traceLines}
            payloadCount={trace.length}
            summary={summary}
            tokenFormat={prefs.tokenFormat}
            calibration={t.charsPerToken(cpt.toFixed(1))}
            t={t}
            onExport={shareTrace}
          />
        ) : null}
      </View>
    );
  };
}
