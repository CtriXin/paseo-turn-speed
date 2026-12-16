import type { PluginButtonContentProps } from "@getpaseo/plugin/client";

/** The popover's style sheet. Kept apart from the component so the body reads
 * as the order of its rows, not as a wall of style objects. */

export type Theme = PluginButtonContentProps["theme"];
export type PopoverStyles = ReturnType<typeof buildStyles>;

export function buildStyles(theme: Theme, compact: boolean) {
  const tabular = { fontVariant: ["tabular-nums" as const] };
  return {
    // Paseo 0.21 hands the popover over with no inset of its own, so the
    // content carries it: without it every row sits on the edge and the
    // right-hand numbers are clipped.
    wrap: {
      gap: compact ? 8 : 10,
      padding: compact ? 16 : 12,
      minWidth: compact ? 240 : 300,
      backgroundColor: theme.colors.surface1,
    },
    group: { gap: compact ? 6 : 8 },
    header: {
      flexDirection: "row" as const,
      justifyContent: "space-between" as const,
      alignItems: "center" as const,
      gap: 12,
    },
    title: { color: theme.colors.foreground, fontSize: 13, fontWeight: "600" as const },
    model: { color: theme.colors.foregroundMuted, fontSize: 11, flexShrink: 1 },
    row: { flexDirection: "row" as const, justifyContent: "space-between" as const, gap: 12 },
    label: { color: theme.colors.foregroundMuted, fontSize: 12 },
    // Rows are short by construction, but a refusal reason plus a duration can
    // still outgrow a narrow popover: let the value wrap and keep it against
    // the right edge where every other number sits.
    value: {
      color: theme.colors.foreground,
      fontSize: 12,
      ...tabular,
      flexShrink: 1,
      textAlign: "right" as const,
    },
    strong: { fontWeight: "600" as const },
    hint: { color: theme.colors.statusWarning, fontSize: 11 },
    // A note that stays on screen for a model that reports no usage is
    // information, not an alarm: it reads in the muted colour.
    note: { color: theme.colors.foregroundMuted, fontSize: 11 },
    trace: { color: theme.colors.foregroundMuted, fontSize: 10, lineHeight: 13, ...tabular },
    traceHead: { color: theme.colors.foreground, fontSize: 11, fontWeight: "600" as const },
    basis: {
      flexDirection: "row" as const,
      justifyContent: "space-between" as const,
      alignItems: "center" as const,
      gap: 8,
    },
    chips: { flexDirection: "row" as const, gap: 4 },
    chip: {
      borderRadius: 6,
      borderWidth: 1,
      borderColor: theme.colors.border,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    chipOn: {
      borderRadius: 6,
      borderWidth: 1,
      borderColor: theme.colors.accent,
      backgroundColor: theme.colors.accent,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    chipText: { color: theme.colors.foregroundMuted, fontSize: 11 },
    chipTextOn: { color: theme.colors.accentForeground, fontSize: 11, fontWeight: "600" as const },
    // Token mix: its heading, with the cache hit rate beside it; the bar and
    // its legend bring their own styles.
    mixHead: {
      flexDirection: "row" as const,
      justifyContent: "space-between" as const,
      alignItems: "center" as const,
      gap: 12,
      marginTop: 2,
    },
    mixTitle: { color: theme.colors.foreground, fontSize: 12, fontWeight: "600" as const },
    mixSide: {
      color: theme.colors.foregroundMuted,
      fontSize: 12,
      ...tabular,
      flexShrink: 1,
      textAlign: "right" as const,
    },
  };
}
