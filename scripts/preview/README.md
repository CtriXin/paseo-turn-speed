# Popover preview

The popover as Paseo will draw it, without Paseo: the real `makeSpeedDetails`
rendered by react-native-web against fixed pretend agents, each in a card
capped at 60vh the way the host caps its popover. For checking layout,
wording, the height cap and taps between releases — the plugin's own tests
cover the numbers, not how they look.

## Build and open

```bash
npm ci                              # once: esbuild and zod come from here
node scripts/preview/build.mjs      # installs preview deps on first run, writes dist/index.html
python3 -m http.server 8765 --bind 127.0.0.1 --directory scripts/preview/dist
```

Then in a browser:

| Page | Shows |
|---|---|
| `http://127.0.0.1:8765/index.html` | every state side by side: finished, estimate-only, running, idle, unfolded, dark |
| `http://127.0.0.1:8765/index.html?solo=1` | one folded popover and its pill, with unique control names |

Open it over http: a `file://` load of the inlined bundle times out in ego.

## What it stands in for

| Real | Here |
|---|---|
| `useSettings`, `useRpc` from the host | `mock-client.ts`: one shared document, a stale revision is a conflict, each call takes 150 ms |
| The preferences copy refetched after a save | refreshed 300 ms later (`Popover` in `entry.tsx`) |
| The popover's 60vh cap and clipping | the card's `maxHeight` and `overflow: hidden` |
| Agents and their turns | `scenes.ts`: four stores with fixed summaries |

The delays are the point. A control that waits for the save before it shows
the new value passes a screenshot and fails the tap test, which reads the page
right after each tap.

## Tap test

```bash
node scripts/preview/check.mjs
```

does the whole round: build, serve the page on a free port, run the tap test
through ego-browser, and stop the server — also when the test fails. It is
the one to run from an agent: nothing is left listening afterwards.

The steps on their own, with the page served:

```bash
ego-browser nodejs < scripts/preview/tap-test.js
```

It taps More, Less and a rate row once each and checks that each takes effect
before the save round trip lands, and that two taps crossing on the wire both
hold. Exit code 1 on a failure; a screenshot of the end state is written to
`/tmp/turn-speed-tap-test.png`.

## Adding a state

Add a store to `scenes.ts` and a card to `App` in `entry.tsx`. Keep invented
figures: real prices, provider names and machine names do not belong in this
repository, which is public.
