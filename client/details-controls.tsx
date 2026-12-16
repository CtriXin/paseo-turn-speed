import { Pressable, Text, View } from "react-native";
import type { PopoverStyles } from "./details-styles";
import type { PillBasis } from "./pill";

/** The two controls of the popover's folded view: the list of rates the pill
 * may lead with, and the row that unfolds the rest. They bring their own
 * styles so `details.tsx` stays the order of its rows. */

type Theme = {
  readonly colors: {
    readonly foreground: string;
    readonly foregroundMuted: string;
    readonly border: string;
    readonly accent: string;
  };
};

/** A label with its value against the right edge, where every number sits. */
export function Row({
  styles,
  label,
  value,
  strong = false,
}: {
  styles: PopoverStyles;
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

export function Hint({ styles, children, quiet = false }: { styles: PopoverStyles; children: string; quiet?: boolean }) {
  return <Text style={quiet ? styles.note : styles.hint}>{children}</Text>;
}

export interface RateOption {
  basis: PillBasis;
  label: string;
  /** Already formatted; `—` when the basis has no rate for this turn. */
  value: string;
  /** True for the basis the pill shows right now. */
  selected: boolean;
  /** Appended to the selected row's accessibility label. */
  selectedNote: string;
}

function pickerStyles(theme: Theme) {
  const tabular = { fontVariant: ["tabular-nums" as const] };
  return {
    heading: { color: theme.colors.foregroundMuted, fontSize: 11 },
    row: {
      flexDirection: "row" as const,
      justifyContent: "space-between" as const,
      alignItems: "center" as const,
      gap: 12,
      paddingVertical: 2,
    },
    labelWrap: { flexDirection: "row" as const, alignItems: "center" as const, gap: 8 },
    dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: theme.colors.border },
    dotOn: { width: 6, height: 6, borderRadius: 3, backgroundColor: theme.colors.accent },
    label: { color: theme.colors.foregroundMuted, fontSize: 12 },
    labelOn: { color: theme.colors.foreground, fontSize: 12, fontWeight: "600" as const },
    value: { color: theme.colors.foregroundMuted, fontSize: 12, ...tabular, textAlign: "right" as const },
    valueOn: { color: theme.colors.foreground, fontSize: 12, fontWeight: "600" as const, ...tabular, textAlign: "right" as const },
  };
}

/** One line per basis, each one tap away from the pill. The three used to be
 * a row of chips that changed only the pill's number, which after a turn
 * reads the same for two of them: side by side, with the pill's own basis
 * marked, the choice shows what it does. */
export function RatePicker({
  theme,
  title,
  options,
  onSelect,
}: {
  theme: Theme;
  title: string;
  options: readonly RateOption[];
  onSelect(basis: PillBasis): void;
}) {
  const styles = pickerStyles(theme);
  if (options.length === 0) return null;
  return (
    <View style={{ gap: 2 }}>
      <Text style={styles.heading}>{title}</Text>
      {options.map((option) => (
        <Pressable
          key={option.basis}
          onPress={() => onSelect(option.basis)}
          accessibilityRole="button"
          accessibilityLabel={`${option.label}${option.selected ? option.selectedNote : ""}`}
        >
          <View style={styles.row}>
            <View style={styles.labelWrap}>
              <View style={option.selected ? styles.dotOn : styles.dot} />
              <Text style={option.selected ? styles.labelOn : styles.label}>{option.label}</Text>
            </View>
            <Text style={option.selected ? styles.valueOn : styles.value}>{option.value}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

/** Unfolds the rows behind the folded view, and folds them back. It writes
 * the same `detail` preference as the settings screen, so the popover opens
 * the way it was last left. */
export function MoreButton({
  theme,
  expanded,
  more,
  less,
  onPress,
}: {
  theme: Pick<Theme, "colors">;
  expanded: boolean;
  more: string;
  less: string;
  onPress(): void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={expanded ? less : more}
      style={{ paddingVertical: 4, marginTop: 2 }}
    >
      <Text style={{ color: theme.colors.accent, fontSize: 12, fontWeight: "600" }}>
        {expanded ? `${less} \u25b4` : `${more} \u25be`}
      </Text>
    </Pressable>
  );
}
