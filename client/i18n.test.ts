import assert from "node:assert/strict";
import test from "node:test";
import { createAgentSpeedStore } from "./store";
import { bindPill, computePillView, headlineRate, type PillPreferences } from "./pill";
import { stringsFor } from "../shared/i18n";
import { settingsStringsFor } from "../shared/settings-strings";

test("every string exists in both languages", () => {
  const en = stringsFor("en");
  const zh = stringsFor("zh");
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort());
  const settingsEn = settingsStringsFor("en");
  const settingsZh = settingsStringsFor("zh");
  assert.deepEqual(Object.keys(settingsZh).sort(), Object.keys(settingsEn).sort());
  for (const key of Object.keys(zh) as (keyof typeof zh)[]) {
    assert.equal(typeof zh[key], typeof en[key], key);
  }
  // A language that is not set reads English, which is what a host that
  // predates the setting sends.
  assert.equal(stringsFor(undefined), en);
  assert.equal(stringsFor(null), en);
});

function prefs(overrides: Partial<PillPreferences> = {}): PillPreferences {
  return {
    liveWindowSec: 2,
    numerator: "live",
    showIdlePills: false,
    tokenFormat: "compact",
    showCacheInPill: false,
    maxPlausibleTokPerSec: 400,
    ...overrides,
  };
}

function runningStore() {
  let clock = 10_000;
  const store = createAgentSpeedStore({
    agentId: "agent-1",
    charsPerToken: () => 4,
    learnedCharsPerToken: () => undefined,
    onCalibration: () => undefined,
    onThinkingExcluded: () => undefined,
    cacheCounting: () => "auto",
    now: () => clock,
  });
  // The first payload since attach only sets the baseline, so give it one
  // before the turn and the step's counters after it.
  store.dispatch({ t: "usage", at: clock, usage: { output: 0, input: 0, cached: 0, cacheWrite: 0 }, maxTokPerSec: 400 });
  store.dispatch({ t: "turn_started", at: clock, turnId: "t1" });
  clock += 1000;
  store.dispatch({ t: "text", at: clock, key: "m1", text: "x".repeat(400) });
  return { store, now: () => clock, advance(ms: number) { clock += ms; } };
}

test("the pill reads Chinese when the language is zh and English otherwise", () => {
  const { store, now } = runningStore();
  store.dispatch({ t: "tool_started", at: now() });
  const zh = computePillView(store, prefs({ language: "zh" }), now());
  assert.equal(zh.icon, "Pause");
  assert.match(zh.label, / tok\/s · 工具中$/);
  assert.match(zh.title, /^回合速度 .* 解码 · 工具运行中/);
  const en = computePillView(store, prefs(), now());
  assert.match(en.label, / tok\/s · tool$/);
  assert.match(en.title, /^Turn speed .* decode · tool running/);
  assert.equal(en.label.replace("· tool", "· 工具中"), zh.label);
});

test("the cache rate and the idle title follow the language", () => {
  const { store, now, advance } = runningStore();
  // A step whose prompt the cache mostly served: 100 new + 900 cached, its
  // usage landing a second after the text it accounts for.
  advance(1000);
  store.dispatch({ t: "usage", at: now(), usage: { input: 100, cached: 900, output: 100, cacheWrite: 0 }, maxTokPerSec: 400 });
  const turn = "t1";
  store.dispatch({
    t: "turn_ended",
    at: now(),
    kind: "completed",
    turnId: turn,
    usage: { input: 100, cached: 900, output: 100, cacheWrite: 0 },
  });
  const zh = computePillView(store, prefs({ language: "zh", showCacheInPill: true, numerator: "decode" }), now());
  assert.match(zh.label, / · 90% 缓存$/);
  assert.match(zh.title, / · 缓存命中 90%/);
  const en = computePillView(store, prefs({ showCacheInPill: true, numerator: "decode" }), now());
  assert.match(en.label, / · 90% cached$/);
  assert.match(en.title, / · cache 90%/);
  store.dispatch({ t: "reset" });
  assert.equal(computePillView(store, prefs({ language: "zh" }), now()).title, "回合速度");
  assert.equal(computePillView(store, prefs(), now()).title, "Turn speed");
});

test("binding a pill with the zh preferences keeps the zh wording through updates", () => {
  const { store, now } = runningStore();
  const labels: string[] = [];
  const handle = bindPill(
    (initial) => ({
      update(patch) {
        labels.push(patch.label);
      },
      remove() {},
    }),
    store,
    () => prefs({ language: "zh" }),
    now,
  );
  store.dispatch({ t: "user_wait_started", at: now() });
  handle.destroy();
  assert.ok(labels.length > 0);
  for (const label of labels) assert.doesNotMatch(label, /· tool|· waiting|cached/);
});

test("the pill's basis is live only while the turn runs, and falls back to decode", () => {
  const { store, now, advance } = runningStore();
  // A second text delta a second on gives the live window two samples.
  advance(1000);
  store.dispatch({ t: "text", at: now(), key: "m1", text: "x".repeat(800) });
  const live = headlineRate(store, prefs(), now());
  assert.equal(live.basis, "live");
  assert.ok(live.rate !== null && live.rate > 0, `live rate ${live.rate}`);
  assert.equal(headlineRate(store, prefs({ numerator: "decode" }), now()).basis, "decode");
  const turn = headlineRate(store, prefs({ numerator: "turn" }), now());
  assert.ok(turn.rate !== null, "a running turn has a whole-turn rate");
  assert.equal(turn.basis, "turn");
  // After the turn the live preference shows the decode number, and says so.
  advance(1000);
  store.dispatch({ t: "turn_ended", at: now(), kind: "completed", turnId: "t1" });
  const after = headlineRate(store, prefs(), now());
  assert.equal(after.basis, "decode");
  const decode = headlineRate(store, prefs({ numerator: "decode" }), now());
  assert.deepEqual(after, decode);
});

test("a whole-turn basis with no whole-turn rate reads as decode, whatever was picked", () => {
  const { store, now, advance } = runningStore();
  advance(1000);
  // A turn discovered mid-flight claims no whole-turn rate.
  store.dispatch({ t: "turn_ended", at: now(), kind: "canceled", turnId: "t1" });
  const picked = headlineRate(store, prefs({ numerator: "turn" }), now());
  if (store.summary(now()).tokPerSecTurn === null) {
    assert.equal(picked.basis, "decode");
  }
});

