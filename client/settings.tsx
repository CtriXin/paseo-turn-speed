import type { ComponentType } from "react";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useRpc, useSettings } from "@getpaseo/plugin/client";
import {
  SettingsAction,
  SettingsCard,
  SettingsInput,
  SettingsRow,
  SettingsSection,
  SettingsSelect,
  SettingsSwitch,
} from "@getpaseo/plugin/client/ui";
import { pricing, pricingCatalogRpc, type PricingDoc, type PricingSnapshot } from "../shared/cost";
import { meterState, preferences, type Preferences } from "../shared/preferences";
import type { Rate } from "../shared/pricing";
import { settingsStringsFor } from "../shared/settings-strings";
import { RateFields, parseRate, rateText, type RateText } from "./settings-rates";

export function makeSettingsScreen(onSaved: () => void): ComponentType<PluginSurfaceProps> {
  return function SpeedSettings({ theme, layout }: PluginSurfaceProps) {
    const settings = useSettings(preferences);
    const stateDoc = useSettings(meterState);
    const pricingDoc = useSettings(pricing);
    const readCatalog = useRpc(pricingCatalogRpc);
    const [manualDraft, setManualDraft] = useState("");
    const [rateDraft, setRateDraft] = useState("");
    const [prefillRateDraft, setPrefillRateDraft] = useState("");
    const [defaultDraft, setDefaultDraft] = useState<RateText | null>(null);
    const [overrideDraft, setOverrideDraft] = useState<RateText>(rateText(null));
    const [overrideModel, setOverrideModel] = useState("");
    const [overrideError, setOverrideError] = useState<string | null>(null);
    const [snapshot, setSnapshot] = useState<PricingSnapshot | null>(null);
    const [catalogVersion, setCatalogVersion] = useState(0);

    const muted = { color: theme.colors.foregroundMuted, fontSize: 12 };
    const error = { color: theme.colors.statusDanger, fontSize: 12 };
    const valueStyle = { color: theme.colors.foregroundMuted, fontSize: 12, fontVariant: ["tabular-nums" as const] };
    const value = { ...valueStyle, color: theme.colors.foreground };
    const link = { color: theme.colors.accent, fontSize: 12 };

    // Which language the screen is in is itself a setting, so it is read as
    // soon as the preferences are, and this screen repaints in the new one.
    const language = settings.status === "ready" ? settings.values.language : null;
    const c = settingsStringsFor(language);

    // The price list as the server last read it: once on open, and again
    // after every save here, since a save can be a new price. The read
    // function is deliberately not a dependency: it is a new closure on
    // every render, and reading again on every render never stops.
    useEffect(() => {
      let alive = true;
      readCatalog({})
        .then((result) => {
          if (alive) setSnapshot(result);
        })
        .catch(() => undefined);
      return () => {
        alive = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [catalogVersion]);

    if (settings.status === "loading") {
      return <Text style={muted}>Loading settings… / 正在加载设置…</Text>;
    }
    if (settings.status === "error" || settings.status === "invalid") {
      return (
        <View style={{ gap: 12 }}>
          <Text style={error}>{settings.error}</Text>
          <SettingsAction
            label={c.retry}
            actionLabel={c.reloadSettings}
            onPress={() => void settings.reload()}
          />
        </View>
      );
    }

    const values = settings.values;
    const save = (patch: Partial<Preferences>) => {
      void settings.save({ ...values, ...patch }, settings.revision).then((ok) => {
        if (ok) onSaved();
      });
    };

    const calibration =
      stateDoc.status === "ready" ? Object.entries(stateDoc.values.calibration) : [];
    const manualOn = values.manualCharsPerToken !== null;

    const pricingReady = pricingDoc.status === "ready";
    const pricingValues: PricingDoc = pricingReady
      ? pricingDoc.values
      : pricing.schema.parse({});
    const savePricing = (patch: Partial<PricingDoc>) => {
      if (!pricingReady) return;
      void pricingDoc.save({ ...pricingDoc.values, ...patch }, pricingDoc.revision).then((ok) => {
        if (ok) {
          onSaved();
          setCatalogVersion((version) => version + 1);
        }
      });
    };
    const defaultText = defaultDraft ?? rateText(pricingValues.defaultRate);
    const overrides = Object.entries(pricingValues.overrides);
    const sourceLine = !snapshot
      ? c.sourceUnknown
      : snapshot.error !== null
        ? c.sourceMissing(snapshot.source, snapshot.error)
        : c.sourceRead(snapshot.source, Object.keys(snapshot.models).length);

    const applyDefaultRate = (): void => {
      const parsed = parseRate(defaultText);
      if (parsed === null) return;
      setDefaultDraft(null);
      savePricing({ defaultRate: parsed });
    };
    const addOverride = (): void => {
      const model = overrideModel.trim();
      const parsed = parseRate(overrideDraft);
      if (model === "" || parsed === null) {
        setOverrideError(c.badRate);
        return;
      }
      setOverrideError(null);
      setOverrideModel("");
      setOverrideDraft(rateText(null));
      savePricing({ overrides: { ...pricingValues.overrides, [model]: parsed } });
    };

    return (
      <View style={{ gap: layout.compact ? 16 : 24 }}>
        <SettingsSection title={c.sectionDisplay}>
          <SettingsCard>
            <SettingsSelect
              label={c.language}
              hint={c.languageHint}
              value={values.language}
              options={[
                { label: c.langZh, value: "zh" },
                { label: c.langEn, value: "en" },
              ]}
              onValueChange={(v) => save({ language: v })}
            />
            <SettingsSelect
              label={c.detail}
              hint={c.detailHint}
              value={values.detail}
              options={[
                { label: c.detailSimple, value: "simple" },
                { label: c.detailFull, value: "full" },
              ]}
              onValueChange={(v) => save({ detail: v })}
            />
          </SettingsCard>
        </SettingsSection>
        <SettingsSection title={c.sectionPill}>
          <SettingsCard>
            <SettingsSwitch
              label={c.idlePill}
              hint={c.idlePillHint}
              value={values.showIdlePills}
              onValueChange={(v) => save({ showIdlePills: v })}
            />
            <SettingsSelect
              label={c.speedBasis}
              hint={c.speedBasisHint}
              value={values.numerator}
              options={[
                { label: c.basisLive, value: "live" },
                { label: c.basisDecode, value: "decode" },
                { label: c.basisTurn, value: "turn" },
              ]}
              onValueChange={(v) => save({ numerator: v })}
            />
            <SettingsSwitch
              label={c.cacheInPill}
              hint={c.cacheInPillHint}
              value={values.showCacheInPill}
              onValueChange={(v) => save({ showCacheInPill: v })}
            />
            <SettingsSelect
              label={c.tokenFormat}
              value={values.tokenFormat}
              options={[
                { label: c.tokenCompact, value: "compact" },
                { label: c.tokenPlain, value: "plain" },
              ]}
              onValueChange={(v) => save({ tokenFormat: v })}
            />
          </SettingsCard>
        </SettingsSection>
        <SettingsSection title={c.sectionLive}>
          <SettingsCard>
            <SettingsSelect
              label={c.window}
              hint={c.windowHint}
              value={String(values.liveWindowSec)}
              options={[
                { label: c.seconds(1), value: "1" },
                { label: c.seconds(2), value: "2" },
                { label: c.seconds(5), value: "5" },
              ]}
              onValueChange={(v) => save({ liveWindowSec: Number(v) as 1 | 2 | 5 })}
            />
            <SettingsSwitch
              label={c.manualCpt}
              hint={c.manualCptHint}
              value={manualOn}
              onValueChange={(v) => save({ manualCharsPerToken: v ? (values.manualCharsPerToken ?? 3.6) : null })}
            />
            {manualOn ? (
              <SettingsInput
                label={c.cpt}
                hint={c.cptHint}
                initialValue={String(values.manualCharsPerToken ?? 3.6)}
                placeholder="3.6"
                onChangeText={setManualDraft}
              />
            ) : null}
            {manualOn ? (
              <SettingsAction
                label={c.apply}
                actionLabel={c.applyValue}
                onPress={() => {
                  const parsed = Number.parseFloat(manualDraft.replace(",", "."));
                  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 12) {
                    save({ manualCharsPerToken: parsed });
                  }
                }}
              />
            ) : null}
            {settings.saveError ? <Text style={error}>{settings.saveError}</Text> : null}
          </SettingsCard>
        </SettingsSection>
        <SettingsSection title={c.sectionAccuracy}>
          <SettingsCard>
            <SettingsInput
              label={c.rateLimit}
              hint={c.rateLimitHint}
              initialValue={String(values.maxPlausibleTokPerSec)}
              placeholder="400"
              onChangeText={setRateDraft}
            />
            <SettingsAction
              label={c.apply}
              actionLabel={c.applyLimit}
              onPress={() => {
                const parsed = Number.parseInt(rateDraft, 10);
                if (Number.isFinite(parsed) && parsed >= 50 && parsed <= 100000) {
                  save({ maxPlausibleTokPerSec: parsed });
                }
              }}
            />
            {settings.saveError ? <Text style={error}>{settings.saveError}</Text> : null}
          </SettingsCard>
        </SettingsSection>
        <SettingsSection title={c.sectionCache} info={c.cacheInfo}>
          <SettingsCard>
            <SettingsSelect
              label={c.cacheReporting}
              hint={c.cacheReportingHint}
              value={values.cacheCounting}
              options={[
                { label: c.cacheAuto, value: "auto" },
                { label: c.cacheInclusive, value: "inclusive" },
                { label: c.cacheSeparate, value: "separate" },
              ]}
              onValueChange={(v) => save({ cacheCounting: v })}
            />
          </SettingsCard>
        </SettingsSection>
        <SettingsSection title={c.sectionPromptSpeed} info={c.promptSpeedInfo}>
          <SettingsCard>
            <SettingsSwitch
              label={c.promptSpeedSwitch}
              hint={c.promptSpeedHint}
              value={values.promptSpeed}
              onValueChange={(v) => save({ promptSpeed: v })}
            />
            {values.promptSpeed ? (
              <>
                <SettingsInput
                  label={c.promptRateLimit}
                  hint={c.promptRateLimitHint}
                  initialValue={String(values.maxPlausiblePrefillTokPerSec)}
                  placeholder="200000"
                  onChangeText={setPrefillRateDraft}
                />
                <SettingsAction
                  label={c.apply}
                  actionLabel={c.applyLimit}
                  onPress={() => {
                    const parsed = Number.parseInt(prefillRateDraft, 10);
                    if (Number.isFinite(parsed) && parsed >= 1000 && parsed <= 2000000) {
                      save({ maxPlausiblePrefillTokPerSec: parsed });
                    }
                  }}
                />
              </>
            ) : null}
            {settings.saveError ? <Text style={error}>{settings.saveError}</Text> : null}
          </SettingsCard>
        </SettingsSection>
        <SettingsSection title={c.sectionCost} info={c.costInfo}>
          <SettingsCard>
            <SettingsRow label={c.source}>
              <Text style={muted} numberOfLines={3} selectable>
                {sourceLine}
              </Text>
            </SettingsRow>
            <SettingsRow label={c.defaultRate} hint={c.defaultRateHint} />
            <RateFields labels={c} value={defaultText} onChange={setDefaultDraft} />
            <SettingsAction label={c.apply} actionLabel={c.saveRate} onPress={applyDefaultRate} />
            {pricingValues.defaultRate !== null ? (
              <SettingsAction
                label={c.apply}
                actionLabel={c.clearRate}
                onPress={() => {
                  setDefaultDraft(null);
                  savePricing({ defaultRate: null });
                }}
              />
            ) : null}
            <SettingsRow
              label={c.overrides}
              hint={overrides.length === 0 ? c.noOverrides : c.overridesHint}
            />
            <SettingsInput
              label={c.overrideModel}
              placeholder="provider/model-id"
              initialValue={overrideModel}
              onChangeText={setOverrideModel}
            />
            <RateFields labels={c} value={overrideDraft} onChange={setOverrideDraft} />
            <SettingsAction
              label={c.apply}
              actionLabel={c.addOverride}
              onPress={addOverride}
              error={overrideError}
            />
            {overrides.map(([model, rate]) => (
              <SettingsRow key={model} label={model}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <Text style={valueStyle} selectable>{`${rate.input} / ${rate.cached} / ${rate.output}`}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${c.removeOverride} ${model}`}
                    onPress={() => {
                      savePricing({
                        overrides: Object.fromEntries(
                          Object.entries(pricingValues.overrides).filter(([id]) => id !== model),
                        ),
                      });
                    }}
                  >
                    <Text style={link}>{c.removeOverride}</Text>
                  </Pressable>
                </View>
              </SettingsRow>
            ))}
            {pricingDoc.status === "ready" && pricingDoc.saveError ? (
              <Text style={error}>{pricingDoc.saveError}</Text>
            ) : null}
          </SettingsCard>
        </SettingsSection>
        <SettingsSection title={c.sectionDiagnostics} info={c.diagnosticsInfo}>
          <SettingsCard>
            <SettingsSwitch
              label={c.traceSwitch}
              hint={c.traceHint}
              value={values.diagnostics}
              onValueChange={(v) => save({ diagnostics: v })}
            />
          </SettingsCard>
        </SettingsSection>
        {/* The learned ratios are what the estimates rest on: worth reading
            while checking a number, noise the rest of the time. They sit with
            the diagnostics, as the popover's calibration row does. */}
        {values.diagnostics ? (
          <SettingsSection title={c.sectionCalibration} info={c.calibrationInfo}>
            <SettingsCard>
              {calibration.length === 0 ? (
                <SettingsRow label={c.noMeasurements} />
              ) : (
                // The host's row, not a bare flex line: it then reads like
                // every other setting on the screen.
                calibration.map(([model, cpt]) => (
                  <SettingsRow key={model} label={model}>
                    <Text style={value}>{c.charsPerTok(cpt.toFixed(2))}</Text>
                  </SettingsRow>
                ))
              )}
            </SettingsCard>
          </SettingsSection>
        ) : null}
      </View>
    );
  };
}
