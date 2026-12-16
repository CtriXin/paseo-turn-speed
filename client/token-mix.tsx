import { Text, View } from "react-native";
import { fmtPercent, fmtTokensSI } from "./format";

/** The turn's tokens by what they cost: one bar split three ways and a line
 * per share, the picture the usage monitor draws for a whole session, here
 * for the turn in front of the reader. */

type Theme = {
  readonly colors: {
    readonly foreground: string;
    readonly foregroundMuted: string;
    readonly surface2: string;
  };
};

/** One share of the mix: its colour, its tokens, and its name. */
export interface MixPart {
  key: "input" | "cached" | "output";
  color: string;
  tokens: number;
  label: string;
}

function buildStyles(theme: Theme) {
  const tabular = { fontVariant: ["tabular-nums" as const] };
  return {
    track: {
      flexDirection: "row" as const,
      height: 6,
      borderRadius: 3,
      backgroundColor: theme.colors.surface2,
      overflow: "hidden" as const,
    },
    // `minWidth` keeps a share of a fraction of a percent on screen: the
    // bar would otherwise show nothing where the legend shows a number.
    fill: { flexGrow: 1, flexBasis: 0, minWidth: 3 },
    legend: { flexDirection: "row" as const, alignItems: "center" as const, gap: 6 },
    swatch: { width: 8, height: 8, borderRadius: 2 },
    legendLabel: { color: theme.colors.foregroundMuted, fontSize: 12, flex: 1 },
    legendValue: { color: theme.colors.foreground, fontSize: 12, ...tabular },
    legendPct: {
      color: theme.colors.foregroundMuted,
      fontSize: 12,
      ...tabular,
      minWidth: 44,
      textAlign: "right" as const,
    },
  };
}

export function TokenMix({ theme, parts }: { theme: Theme; parts: readonly MixPart[] }) {
  const styles = buildStyles(theme);
  const total = parts.reduce((sum, part) => sum + part.tokens, 0);
  if (total <= 0) return null;
  return (
    <View style={{ gap: 6 }}>
      <View style={styles.track}>
        {parts.map((part) => (
          <View key={part.key} style={{ ...styles.fill, flexGrow: part.tokens, backgroundColor: part.color }} />
        ))}
      </View>
      {parts.map((part) => (
        <View key={part.key} style={styles.legend}>
          <View style={{ ...styles.swatch, backgroundColor: part.color }} />
          <Text style={styles.legendLabel}>{part.label}</Text>
          <Text style={styles.legendValue}>{fmtTokensSI(part.tokens)}</Text>
          <Text style={styles.legendPct}>{fmtPercent(part.tokens / total)}</Text>
        </View>
      ))}
    </View>
  );
}
