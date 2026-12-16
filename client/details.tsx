import type { ComponentType } from "react";
import { useEffect, useMemo, useReducer, useSyncExternalStore } from "react";
import { Pressable, Text, View } from "react-native";
import type { PluginButtonContentProps } from "@getpaseo/plugin/client";
import { useSettings } from "@getpaseo/plugin/client";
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
import { prefillReport } from "./meter";
import type { AgentSpeedStore } from "./store";
import { EMPTY_TEAM, type TeamView } from "./team";
import {
  auditTurn,
  encodeTrace,
  exportTrace as buildTraceExport,
  formatTrace,
  MAX_TRACE,
} from "./trace";
import { preferences, type Preferences } from "../shared/preferences";
import { stringsFor } from "../shared/i18n";
import type { SessionTotals } from "../shared/totals";
import { billableTokens } from "../shared/pricing";
import type { PricingStore } from "./pricing-catalog";

type Styles = PopoverStyles;

function Row({
  styles,
  label,
  value,
  strong = false,
}: {
  styles: Styles;
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={strong ? { ...styles.value, ...styles.strong } : styles.value}>{value}</Text>
    </View>
  );
}

function Hint({ styles, children, quiet = false }: { styles: Styles; children: string; quiet?: boolean }) {
  return <Text style={quiet ? styles.note : styles.hint}>{children}</Text>;
}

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
  onPrefsSaved: () => void,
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
    const styles = useMemo(() => buildStyles(theme, layout.compact), [theme, layout.compact]);
    const prefs = getPrefs();
    const t = stringsFor(prefs.language);
    // `simple` keeps what a person scans; the counters behind the numbers
    // (whole-turn rate, thinking, steps, calibration) come back in `full`.
    const full = prefs.detail === "full";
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
    const basis = settings.status === "ready" ? settings.values.numerator : null;
    const setBasis = (value: "live" | "decode" | "turn") => {
      if (settings.status !== "ready" || settings.values.numerator === value) return;
      void settings
        .save({ ...settings.values, numerator: value }, settings.revision)
        .then((ok) => {
          if (ok) onPrefsSaved();
        });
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

    const model = store.model ?? store.provider ?? "";
    return (
      <View style={styles.wrap}>
        <View style={styles.header}>
          <Text style={styles.title}>
            {running ? (state.pausedAt !== null ? "\u23f8 " : "\u26a1 ") : ""}
            {fmtTokPerSec(summary.tokPerSecDecode, summary.approx)} {t.decode}
          </Text>
          {model ? (
            <Text style={styles.model} numberOfLines={1} ellipsizeMode="middle">
              {model}
            </Text>
          ) : null}
        </View>
        {basis !== null ? (
          <View style={styles.basis}>
            <Text style={styles.label}>{t.pillShows}</Text>
            <View style={styles.chips}>
              {(["live", "decode", "whole"] as const).map((label) => {
                const value = label === "whole" ? "turn" : label;
                const on = basis === value;
                const text = label === "live" ? t.basisLive : label === "decode" ? t.basisDecode : t.basisWhole;
                return (
                  <Pressable
                    key={label}
                    onPress={() => setBasis(value)}
                    style={on ? styles.chipOn : styles.chip}
                  >
                    <Text style={on ? styles.chipTextOn : styles.chipText}>{text}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
        {running && live !== null ? (
          <Row styles={styles} label={t.liveRow(prefs.liveWindowSec)} value={fmtTokPerSec(live, summary.approx)} />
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
        {full && summary.tokPerSecTurn !== null ? (
          <Row
            styles={styles}
            label={t.wholeTurn}
            value={fmtTokPerSec(summary.tokPerSecTurn, summary.approx)}
          />
        ) : null}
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
        {full && summary.thinkingTokens >= 10 ? (
          <Row
            styles={styles}
            label={t.thinking}
            value={`${approx(fmtTokens(summary.thinkingTokens, prefs.tokenFormat), true)} ${t.tok} ${t.thinkingNote}`}
          />
        ) : null}
        {full && summary.cacheHitRate !== null ? (
          <Row
            styles={styles}
            label={t.cacheHit}
            value={`${fmtPercent(summary.cacheHitRate)} \u00b7 ${t.cachedOf(
              fmtTokens(summary.cachedTokens, prefs.tokenFormat),
              fmtTokens(summary.promptTokens, prefs.tokenFormat),
            )}`}
          />
        ) : null}
        {full ? (
          <Row
            styles={styles}
            label={t.steps}
            value={`${summary.steps}${summary.waitMs > 0 ? ` \u00b7 ${t.gaps} ${fmtDuration(summary.waitMs)}` : ""}`}
          />
        ) : null}
        {summary.toolMs > 0 || summary.tooling ? (
          <Row
            styles={styles}
            label={summary.tooling ? t.inATool : t.toolTime}
            value={fmtDuration(summary.toolMs)}
          />
        ) : null}
        {summary.waiting ? (
          <Row styles={styles} label={t.waitingForYou} value={fmtDuration(summary.userWaitMs)} />
        ) : full && summary.userWaitMs > 0 ? (
          <Row styles={styles} label={t.userWait} value={fmtDuration(summary.userWaitMs)} />
        ) : null}
        {team.members.length > 0 || summary.delegated || summary.delegatedMs > 0 ? (
          <Row
            styles={styles}
            label={summary.delegated ? t.subagents : t.delegated}
            value={
              team.running > 0
                ? `${t.running(team.running)} \u00b7 ${fmtDuration(summary.delegatedMs)}`
                : fmtDuration(summary.delegatedMs)
            }
          />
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
        {full && summary.partial && summary.observedMs !== null && summary.totalMs !== null ? (
          <Row
            styles={styles}
            label={t.observed}
            value={t.observedOf(fmtDuration(summary.observedMs), fmtDuration(summary.totalMs))}
          />
        ) : null}
        {full ? <Row styles={styles} label={t.calibration} value={t.charsPerToken(cpt.toFixed(1))} /> : null}
        {summary.partial ? <Hint styles={styles}>{t.partialHint}</Hint> : null}
        {noUsage ? (
          <Hint styles={styles} quiet>{store.everSawUsage ? t.noUsageCall : t.noUsageEver}</Hint>
        ) : null}
        {audit ? (
          <View style={{ gap: 3 }}>
            <Row
              styles={styles}
              label={t.usagePayloads}
              value={`${audit.events} \u00b7 ${audit.stepEvents} windows${
                audit.seededEvents ? ` \u00b7 ${audit.seededEvents} baseline` : ""
              }${audit.restartedEvents ? ` \u00b7 ${audit.restartedEvents} reset` : ""}`}
            />
            <Row
              styles={styles}
              label={t.callsBehindSteps}
              value={`${audit.calls}${audit.callsOpen ? ` (+${audit.callsOpen} open)` : ""}${
                audit.aggregatedSteps ? ` \u00b7 ${audit.aggregatedSteps} grouped` : ""
              }`}
            />
            {audit.maxStepPrompt > 0 ? (
              <Row
                styles={styles}
                label={t.largestStepPrompt}
                value={`${fmtTokens(audit.maxStepPrompt, prefs.tokenFormat)}${
                  audit.impossiblePrompt > 0 ? ` \u00b7 ${t.overContext}` : ""
                }${audit.clampedPromptEvents > 0 ? ` \u00b7 ${t.claimClamped}` : ""}`}
              />
            ) : null}
            {summary.unattributedTokens + summary.implausibleTokens > 0 ? (
              <Row
                styles={styles}
                label={t.tokensWithoutWindow}
                value={`${fmtTokens(summary.unattributedTokens, prefs.tokenFormat)} ${t.unmeasured}${
                  summary.implausibleTokens > 0
                    ? ` \u00b7 ${fmtTokens(summary.implausibleTokens, prefs.tokenFormat)} ${t.refused}`
                    : ""
                }`}
              />
            ) : null}
            {traceLines ? (
              <Text style={styles.trace} selectable numberOfLines={10} ellipsizeMode="tail">
                {traceLines}
              </Text>
            ) : null}
            <Pressable onPress={shareTrace}>
              <Text style={styles.traceHead}>{t.exportTrace(trace.length)}</Text>
            </Pressable>
            {audit.notes.map((note) => (
              <Text key={note} style={styles.hint}>
                {`\u26a0 ${note}`}
              </Text>
            ))}
          </View>
        ) : null}
      </View>
    );
  };
}
