import { Pressable, Text, View } from "react-native";
import type { PopoverStyles } from "./details-styles";
import { fmtTokens } from "./format";
import type { TurnSummary } from "./meter";
import type { Strings } from "../shared/i18n";
import type { auditTurn } from "./trace";

/** The diagnostics block of the popover: the usage payloads as they arrived,
 * the calls behind the steps, and the export for the verification script.
 * Shown only with the diagnostics setting on, folded or unfolded. */

type Theme = {
  readonly colors: {
    readonly foreground: string;
    readonly foregroundMuted: string;
  };
};

export function DiagnosticsBlock({
  theme,
  styles,
  audit,
  traceLines,
  payloadCount,
  summary,
  tokenFormat,
  calibration,
  t,
  onExport,
}: {
  theme: Theme;
  styles: PopoverStyles;
  audit: NonNullable<ReturnType<typeof auditTurn>>;
  traceLines: string;
  payloadCount: number;
  summary: TurnSummary;
  tokenFormat: "compact" | "plain";
  /** The chars-per-token figure the estimate rests on, already formatted. */
  calibration: string;
  t: Strings;
  onExport(): void;
}) {
  return (
    <View style={{ gap: 3 }}>
      <Row styles={styles} label={t.calibration} value={calibration} />
      <Row styles={styles} label={t.usagePayloads} value={`${audit.events} \u00b7 ${audit.stepEvents} windows${
        audit.seededEvents ? ` \u00b7 ${audit.seededEvents} baseline` : ""
      }${audit.restartedEvents ? ` \u00b7 ${audit.restartedEvents} reset` : ""}`} />
      <Row styles={styles} label={t.callsBehindSteps} value={`${audit.calls}${audit.callsOpen ? ` (+${audit.callsOpen} open)` : ""}${
        audit.aggregatedSteps ? ` \u00b7 ${audit.aggregatedSteps} grouped` : ""
      }`} />
      {audit.maxStepPrompt > 0 ? (
        <Row
          styles={styles}
          label={t.largestStepPrompt}
          value={`${fmtTokens(audit.maxStepPrompt, tokenFormat)}${
            audit.impossiblePrompt > 0 ? ` \u00b7 ${t.overContext}` : ""
          }${audit.clampedPromptEvents > 0 ? ` \u00b7 ${t.claimClamped}` : ""}`}
        />
      ) : null}
      {summary.unattributedTokens + summary.implausibleTokens > 0 ? (
        <Row
          styles={styles}
          label={t.tokensWithoutWindow}
          value={`${fmtTokens(summary.unattributedTokens, tokenFormat)} ${t.unmeasured}${
            summary.implausibleTokens > 0
              ? ` \u00b7 ${fmtTokens(summary.implausibleTokens, tokenFormat)} ${t.refused}`
              : ""
          }`}
        />
      ) : null}
      {traceLines ? (
        <Text style={styles.trace} selectable numberOfLines={10} ellipsizeMode="tail">
          {traceLines}
        </Text>
      ) : null}
      <Pressable onPress={onExport} accessibilityRole="button">
        <Text style={{ ...styles.traceHead, color: theme.colors.foreground }}>
          {t.exportTrace(payloadCount)}
        </Text>
      </Pressable>
      {audit.notes.map((note) => (
        <Text key={note} style={styles.hint}>
          {`\u26a0 ${note}`}
        </Text>
      ))}
    </View>
  );
}

function Row({ styles, label, value }: { styles: PopoverStyles; label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}
