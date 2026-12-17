/**
 * A tap test for the popover, run inside ego-browser's script runtime:
 *
 *   ego-browser nodejs < scripts/preview/tap-test.js
 *
 * With the preview page served at http://127.0.0.1:8765 (see build.mjs), or
 * at TURN_SPEED_PREVIEW_URL when check.mjs starts it on another port. It
 * taps each control once and reads the popover straight after the tap, before
 * the mock's save round trip has had time to land — the moment at which a
 * control that waits for the save still shows the old value. Exit code 1 when
 * any check fails.
 */

const BASE = process.env.TURN_SPEED_PREVIEW_URL ?? "http://127.0.0.1:8765/index.html?solo=1";
const NAME = "turn-speed tap test";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const entry = (await listTaskSpaces()).find((space) => space.name === NAME);
const task = entry ? await useTaskSpace(NAME) : await createTaskSpace(NAME);
const page = entry ? task.page("p1") : task.page("p1");
await page.cdp("Emulation.setDeviceMetricsOverride", { width: 560, height: 620, deviceScaleFactor: 2, mobile: false });
await page.goto(`${BASE}&r=${Date.now()}`);
await page.waitForSelector("text=更多", { state: "visible", timeout: 15000 });

// What the page shows right now. A rate row is marked by the colour of its
// dot: the accent colour when it is the pill's basis, the border colour otherwise.
const read = () =>
  page.evaluate(() => {
    const card = [...document.querySelectorAll("div")].find((node) => node.style.borderRadius === "10px");
    const dots = [...card.querySelectorAll("div")].filter((node) => node.style.width === "6px" && node.style.height === "6px");
    return {
      headline: card.innerText.split("\n")[0],
      marked: dots.filter((node) => node.style.backgroundColor === "rgb(37, 99, 235)").map((node) => node.parentElement.innerText.trim().split("\n")[0]),
      unfolded: card.innerText.includes("首字延迟"),
    };
  });

// The first control with this accessible name, by ref from a fresh snapshot:
// unfolded, there are two "收起" and the pinned one comes first.
const firstRef = async (name) => {
  const snapshot = String(await page.snapshot());
  // The name is matched as a prefix: a rate row that is the pill's basis
  // carries a note after its name.
  const match = snapshot.match(new RegExp(`ref=(\\d+)[^\\n]*(?:name="${name}|button "${name})|button "${name}[^"\\n]*" \\[ref=(\\d+)`));
  if (!match) throw new Error(`no control named ${name} on the page`);
  return `@${match[1] ?? match[2]}`;
};
const tap = async (name, label) => page.click(await firstRef(name), { label });

const checks = [];
const check = (name, ok, seen) => checks.push({ name, ok, seen });

await tap("更多", "unfold the popover once");
const unfoldedAtOnce = await read();
check("更多 ×1 unfolds at once", unfoldedAtOnce.unfolded, unfoldedAtOnce);
await sleep(800);
const unfoldedAfter = await read();
check("stays unfolded after the save round trip", unfoldedAfter.unfolded, unfoldedAfter);

await tap("收起", "fold it back once");
const foldedAtOnce = await read();
check("收起 ×1 folds at once", !foldedAtOnce.unfolded, foldedAtOnce);
await sleep(800);

await tap("全程", "pick the whole-turn rate once");
const pickedAtOnce = await read();
check("全程 ×1 moves the headline at once", pickedAtOnce.headline === "61.0 tok/s 全程", pickedAtOnce);
check("全程 ×1 moves the mark at once", pickedAtOnce.marked.join() === "全程", pickedAtOnce);
await sleep(800);
const pickedAfter = await read();
check("the pick holds after the round trip", pickedAfter.headline === "61.0 tok/s 全程" && pickedAfter.marked.join() === "全程", pickedAfter);

await tap("解码", "pick the decode rate");
await sleep(800);
await tap("全程", "pick the whole-turn rate");
await tap("更多", "then unfold right away");
// The two saves cross: the second meets a new revision and is retried. The
// view must move once and stay — an early hand-over used to fold it back
// for a few hundred ms before the second refetch unfolded it again.
let blinked = false;
let seenUnfolded = false;
for (let tick = 0; tick < 40; tick += 1) {
  await sleep(40);
  const state = await read();
  if (state.unfolded) seenUnfolded = true;
  else if (seenUnfolded) blinked = true;
}
const both = await read();
check("two taps that cross on the wire both hold", both.headline === "61.0 tok/s 全程" && both.unfolded, both);
check("… without the view blinking back in between", seenUnfolded && !blinked, { seenUnfolded, blinked });

await page.waitForLoadState();
await page.screenshot({ path: "/tmp/turn-speed-tap-test.png" });
await task.finish({ keep: [] });

const failed = checks.filter((item) => !item.ok);
for (const item of checks) console.log(`${item.ok ? "ok  " : "FAIL"} ${item.name}${item.ok ? "" : ` — ${JSON.stringify(item.seen)}`}`);
console.log(`${checks.length - failed.length}/${checks.length} checks passed; screenshot /tmp/turn-speed-tap-test.png`);
process.exit(failed.length === 0 ? 0 : 1);
