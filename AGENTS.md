# turn-speed, `zh` branch: how to keep changing this

For whoever picks this up with no context — an agent or a person. Read this,
then `git log --oneline -15`, then run `npm run verify` before touching code.

Section numbers are stable, so cite them (`§4.2`) instead of paraphrasing.

## 0. What this is

- A fork of `Drenalol/paseo-turn-speed` (MIT). `main` mirrors upstream; **`zh`
  carries every customization and is the default branch**. Work happens on `zh`.
- A Paseo plugin: a pill in each agent's composer showing tok/s, and a popover
  under it. On `zh` the popover reads in Chinese, is folded by default behind a
  More row, shows three rates as tappable rows, a token mix, session totals and
  an estimated cost.
- **This repository is public.** Never commit real prices, internal provider or
  route names, machine names, account details, or local absolute paths. Tests
  and `scripts/preview` use invented figures on purpose. Before every commit,
  grep the diff for them.
- Where it runs and who it is for are recorded outside the repository, in the
  local agent skill `paseo-turn-speed` on each machine that has it.

## 1. Map of the code

| Path | Role | Touch |
|---|---|---|
| `index.client.tsx` | Client contribution: attaches one store per agent, feeds it from the agent's timeline and usage snapshots, registers the pill and the settings screen, owns the shared preferences copy and the session ledger | Carefully; it is the wiring |
| `index.server.ts` | Registers the settings documents and answers the price-list RPC (reads pi's `models.json` on the daemon host) | Freely |
| `client/meter.ts`, `trace.ts`, `lifecycle.ts` | **The measurement core.** Turns usage deltas and streamed text into decode windows, rates and calibration | Upstream's. Change only with a trace in hand (§8.2) |
| `client/store.ts` | Per-agent holder of the meter state; live-rate samples; calibration hand-off | Seldom |
| `client/pill.tsx` | The composer pill's label and title; `headlineRate` says which basis the pill shows | Freely |
| `client/details.tsx` | The popover's body, in the order of its rows | Freely |
| `client/details-styles.ts`, `details-controls.tsx`, `details-diagnostics.tsx`, `token-mix.tsx` | Style sheet; rate picker, More row, Row, Hint; diagnostics block; token mix bar | Freely |
| `client/cost-rows.ts`, `pricing-catalog.ts`, `session.ts`, `prefs-save.ts` | Cost and session lines; price-list store; session ledger; saving with a conflict retry | Freely; each is pure or near-pure and unit-tested |
| `client/settings.tsx`, `settings-rates.tsx` | The settings screen; its typed rate fields | Freely |
| `shared/preferences.ts` | The preferences schema and the per-model calibration document | Add fields with a default |
| `shared/i18n.ts`, `settings-strings.ts` | Popover and pill strings; settings strings, both languages | Both languages at once (§4.5) |
| `shared/pricing.ts`, `pi-pricing.ts`, `cost.ts`, `totals.ts` | Rate matching, cost arithmetic, reading pi's price list, settings documents and RPC contracts | Freely; pure |

## 2. How the numbers flow

- Paseo pushes an agent snapshot whenever its usage changes. The plugin
  dispatches each one into the store, which differences it against the last.
  Paseo's usage for an agent is **cumulative within a turn** (verified against
  the provider's own records), which is what the differencing assumes.
- The popover and the pill read `store.summary(now)`. Rows behind More, the
  token mix and the cost lines are all derived from that summary at render.
- A finished turn is added to the agent's session total (`client/session.ts`)
  and written as an increment, so a reload or a second client neither loses
  nor doubles a turn.
- The price list is read by the server on every request and cached on the
  client; `cost-rows.ts` prices the turn and the session from it.

## 3. Verify before every commit

```bash
npm ci            # once; only typecheck and tests need it
npm run verify    # typecheck + node --test + the client bundle check
```

- `tsc --noEmit` covers everything except `scripts/preview`.
- `node --test` runs every `*.test.ts` listed in `tsconfig.test.json`.
- `check-client-bundle.mjs` builds the client the way Paseo does and refuses
  what the mobile engine cannot parse (§4.1).

## 4. Rules the code must keep

1. **No classes, no dynamic `import()`, no `import.meta`, no regex lookbehind,
   no static blocks** in anything the client bundle includes. Hermes rejects
   them. Use closure factories, as `store.ts` and `session.ts` do.
2. **The test build cannot see `@getpaseo/plugin`.** `tsconfig.test.json`
   resolves modules the Node 10 way and that package publishes only
   `exports`. So a module that value-imports it cannot be reached from a
   test. Keep tested logic in files that do not: everything under `shared/`
   except `cost.ts`, and the pure modules in `client/`.
3. **Add a new test file to `tsconfig.test.json`**, and trust the test count
   only after a clean build: `mv .tmp-test /tmp/trash-$(date +%s)` first. A
   count that did not move means the file did not run.
4. **Files stay under 450 lines, with no bare `any`.** Split by role, as the
   popover was (`details-*.tsx`, `token-mix.tsx`).
5. **Strings come in both languages at once.** `client/i18n.test.ts` fails on
   a key present in one language only. English keeps the upstream wording
   word for word: upstream's `client/pill.test.ts` asserts on it. Chinese is
   where the reading is designed; see §9 for what the owner asks of it.
6. **A control shows its effect on the tap.** Render from the value just
   picked, write behind it (`client/prefs-save.ts`), hand over to the shared
   copy only when it is current, and only from the latest tap. §5.3 tests it.
7. **The popover must fit the host's cap.** Paseo clips the popover at 60% of
   the viewport (`max-h-[60svh]`). The body is a `ScrollView` sized against
   that, and unfolded, the way back is pinned under the header.

## 5. Seeing the popover

`scripts/preview` renders the real popover with react-native-web against fixed
pretend agents, without Paseo.

```bash
node scripts/preview/build.mjs      # installs its own deps once; writes dist/index.html
python3 -m http.server 8765 --bind 127.0.0.1 --directory scripts/preview/dist
```

5.1 `http://127.0.0.1:8765/index.html` shows every state side by side; `?solo=1`
leaves one folded popover for a tap test. `PREVIEW_DEV=1` builds React's
development build for full error messages. Details: `scripts/preview/README.md`.

5.2 **What it can and cannot tell you.** Layout, wording, order of rows, the
height cap, and taps: yes. The host's own padding, font and chrome: no — only a
screenshot from the owner can. The host's settings screen is not previewed at
all; its rows are the host's components.

5.3 **Tap test**, as one command:

```bash
node scripts/preview/check.mjs
```

It builds the preview, serves it on a free port, taps each control once and
reads the page before the mock's save round trip lands, checks that two
crossing taps hold without the view blinking back, and stops the server — also
when a check fails. Exit code 1 on a failure; nothing is left listening. Run it
after any change to `details.tsx`, `details-controls.tsx` or `prefs-save.ts`.

Serving the page yourself for §5.1? Stop that server when done: nothing
reaps it for you.

## 6. Change, release, follow upstream

6.1 **On a machine with a checkout**, the loop is:

```bash
npm run verify
paseo plugin install "$(pwd)"              # local source, for the development loop
paseo plugin reload turn-speed             # after every source edit
paseo plugin logs turn-speed               # the server side; the popover logs to the app console
```

6.2 **Release** is a commit on `zh`, pushed, then on every machine that runs it:

```bash
paseo plugin update turn-speed --ref zh --yes
paseo plugin ls | grep turn-speed          # running, at the new commit
```

`--ref zh` every time: the plugin's source record keeps the remote but not the
ref, and the branch is `zh` by default only as a second guard.

6.3 **Replacing an installation** goes through `paseo plugin remove turn-speed`
first, and **remove deletes `~/.paseo/plugin-settings/turn-speed/` too** — the
learned calibration and the preferences. Copy the directory aside, install,
copy it back, reload.

6.4 **Following upstream**:

```bash
git fetch upstream
git checkout main && git merge --ff-only upstream/main
git checkout zh && git rebase main
npm run verify
git push origin zh          # and main when it moved
```

Then §6.2 on every machine.

6.5 Commit messages say what a reader of the popover will notice and why, in
English, as the log does. One commit per change a reader could object to.

## 7. Settings documents

All host-scoped, under `~/.paseo/plugin-settings/turn-speed/`:

| File | Holds | Written by |
|---|---|---|
| `preferences.json` | Language, folded or unfolded, the pill's basis, the accuracy limits | The popover, the settings screen |
| `meter-state.json` | Per model: learned chars per output token, and whether its output excludes thinking | The store, as it learns |
| `session-totals.json` | Per agent: tokens over its finished turns, as increments | The session ledger |
| `pricing.json` | Default rate, per-model rates, an optional price-list path | The settings screen |

The price list itself is not stored: it is read from pi's `models.json` on the
daemon host, per request (§2).

## 8. Known limits and open items

8.1 **The real host is seen only by the owner.** An agent cannot open Paseo's
own interface here without the owner's password and must not go looking for
it. Padding, the header's model name against the host's corner control, and
the feel of a tap are confirmed by a screenshot from the owner, one per change.

8.2 **The calibration is wrong for CJK output.** `calibrate()` pairs visible
text characters with a step's output tokens and drops samples below 1.5
chars/token. Chinese prose is about 1.6, and a step's output also carries
tool-call arguments, so most true samples are dropped and the blend drifts
high (one model: 3.9 in the morning, 6.25 by the afternoon, against a
measured 1.6 for prose and 3.8 with thinking). It only reaches numbers that
are estimates: the live rate while a turn runs, and turns on a model that
reports no usage, marked `≈`. Turns with reported usage are exact. The cause
of the drift is **not** established: it needs a trace, exported from the
popover with diagnostics on and read with `scripts/verify-against-db.mjs`.

8.3 **The cost is an estimate by construction**: a list price times tokens
that are themselves estimated where no usage is reported. Paseo's own cost
is not preferred when the host reports one.

8.4 Upstream issue **`Drenalol/paseo-turn-speed#8`** reports the popover's
missing inset on Paseo 0.21. No pull request yet.

8.5 A workspace linter fails this tree on upstream's own files (`meter.ts`,
`trace.ts`, `index.client.tsx` are over 450 lines; the lockfile is npm's).
Inherited, not fixed here.

## 9. What the owner asks of it

In his words, kept as said, because they are the spec:

- 「把没用的去掉，增加一些更有效的内容」— remove what is not useful; add what is.
- 「抓重点，没用的可以删掉，点击后再看更多」— lead with the point; the rest behind a click.
- 「花费给我约等于就好，我看看就行；token 计数和速率准确就行」— cost may be
  an estimate; token counts and rates must be right.
- 「主要样式」— the look is the point, over the mechanism behind it.

Practically: the folded popover is the product; everything else is behind
More. A screenshot sent without a caption is about what it shows — ask what
to look at before investigating anything else in it. He reads Chinese; replies
to him lead with the result.
