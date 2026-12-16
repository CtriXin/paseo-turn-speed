import type { ReactNode } from "react";
import { SettingsInput } from "@getpaseo/plugin/client/ui";
import type { Rate } from "../shared/pricing";

/** The typed side of the cost settings: a rate as three text fields. */

/** The three prices of one rate, as typed: blank means zero. */
export type RateText = Record<keyof Rate, string>;

export function rateText(rate: Rate | null): RateText {
  return {
    input: rate ? String(rate.input) : "",
    cached: rate ? String(rate.cached) : "",
    output: rate ? String(rate.output) : "",
  };
}

/** A typed rate: a blank field is zero, a rate of all zeros is a free
 * model typed on purpose, and anything that is not a number of 0 or more
 * makes the whole rate invalid rather than silently reading as zero. */
export function parseRate(text: RateText): Rate | null {
  const parse = (raw: string): number => {
    const trimmed = raw.trim();
    if (trimmed === "") return 0;
    const value = Number.parseFloat(trimmed.replace(",", "."));
    return Number.isFinite(value) && value >= 0 ? value : Number.NaN;
  };
  const rate = { input: parse(text.input), cached: parse(text.cached), output: parse(text.output) };
  return Number.isNaN(rate.input) || Number.isNaN(rate.cached) || Number.isNaN(rate.output) ? null : rate;
}

export function RateFields({
  labels,
  value,
  onChange,
}: {
  /** Labels for the three fields. */
  labels: { rateInput: string; rateCached: string; rateOutput: string };
  value: RateText;
  onChange(next: RateText): void;
}) {
  const field = (key: keyof Rate, label: string) => (
    <SettingsInput
      label={label}
      initialValue={value[key]}
      placeholder="0"
      onChangeText={(text) => onChange({ ...value, [key]: text })}
    />
  );
  return (
    <>
      {field("input", labels.rateInput)}
      {field("cached", labels.rateCached)}
      {field("output", labels.rateOutput)}
    </>
  );
}
