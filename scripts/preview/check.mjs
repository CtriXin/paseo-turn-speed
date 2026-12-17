// The popover preview as one command: build, serve on a free port, run the
// tap test through ego-browser, stop the server — also when the test fails.
//
//   node scripts/preview/check.mjs
//
// Exit code is the tap test's: 0 when every check passed. Leaves no process
// behind, so an agent can run it without a cleanup step to remember.

import { spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

const build = spawnSync(process.execPath, [path.join(here, "build.mjs")], { stdio: "inherit" });
if (build.status !== 0) process.exit(build.status ?? 1);

/** The first port from `start` that nothing is listening on. */
const freePort = (start) =>
  new Promise((resolve) => {
    const probe = createServer();
    probe.once("error", () => resolve(freePort(start + 1)));
    probe.listen(start, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

const port = await freePort(8765);
const url = `http://127.0.0.1:${port}/index.html?solo=1`;
const server = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1", "--directory", path.join(here, "dist")], {
  stdio: "ignore",
});
const stop = () => server.kill("SIGTERM");
process.on("exit", stop);
process.on("SIGINT", () => process.exit(130));
process.on("SIGTERM", () => process.exit(143));

const deadline = Date.now() + 10000;
for (;;) {
  try {
    if ((await fetch(url)).ok) break;
  } catch {
    // not up yet
  }
  if (Date.now() > deadline) {
    console.error("the preview server did not come up");
    process.exit(1);
  }
  await new Promise((resolve) => setTimeout(resolve, 100));
}

console.log(`preview served at ${url}`);
// stdin must be a pipe for `input` to reach the child: with stdio "inherit"
// Node drops `input`, ego-browser reads an empty script, does nothing, and
// exits 0 — a green that means nothing.
const test = spawnSync("ego-browser", ["nodejs"], {
  input: readFileSync(path.join(here, "tap-test.js")),
  stdio: ["pipe", "inherit", "inherit"],
  env: { ...process.env, TURN_SPEED_PREVIEW_URL: url },
});
const report = (test.status ?? 1) === 0 ? "tap test passed" : `tap test failed (exit ${test.status})`;
console.log(report);
process.exit(test.status ?? 1);
