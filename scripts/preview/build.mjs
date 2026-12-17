// Builds the popover preview: scripts/preview/entry.tsx bundled with
// react-native-web into one self-contained HTML page.
//
//   node scripts/preview/build.mjs            → scripts/preview/dist/index.html
//
// The preview needs react-dom and react-native-web, which cannot live in the
// project's node_modules (react-native-web's peer range conflicts with the
// react-native the plugin typechecks against). They are installed once, apart,
// under scripts/preview/.deps, and the bundle aliases `react`, `react-dom` and
// `react-native` there. The host modules the popover imports are stood in for
// by ./mock-client.ts. Run `npm ci` in the project first: esbuild and zod come
// from its dev dependencies.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const deps = path.join(here, ".deps");
const dist = path.join(here, "dist");

// React 19 refuses to render when `react` and `react-dom` differ by so much as
// a patch version, so the two are pinned to the same one. Every `react`
// import in the bundle resolves to this copy, the project's own included.
const PREVIEW_DEPS = ["react@19.1.10", "react-dom@19.1.10", "react-native-web@0.22.0"];

if (!existsSync(path.join(deps, "node_modules", "react-native-web"))) {
  mkdirSync(deps, { recursive: true });
  console.log(`installing preview dependencies into ${path.relative(root, deps)} …`);
  execFileSync(
    "npm",
    [
      "install",
      "--prefix",
      deps,
      "--no-save",
      "--no-package-lock",
      "--no-audit",
      "--no-fund",
      "--ignore-scripts",
      "--legacy-peer-deps",
      ...PREVIEW_DEPS,
    ],
    { stdio: "inherit" },
  );
}

const modules = path.join(deps, "node_modules");
const result = await build({
  entryPoints: [path.join(here, "entry.tsx")],
  absWorkingDir: root,
  bundle: true,
  format: "iife",
  jsx: "automatic",
  platform: "browser",
  target: "es2020",
  // PREVIEW_DEV=1 builds React's development build: full error messages on
  // the page console, at the cost of a larger bundle.
  define: { "process.env.NODE_ENV": process.env.PREVIEW_DEV === "1" ? '"development"' : '"production"' },
  alias: {
    react: path.join(modules, "react"),
    "react-dom": path.join(modules, "react-dom"),
    "react-native": path.join(modules, "react-native-web"),
    "@getpaseo/plugin/client": path.join(here, "mock-client.ts"),
  },
  logLevel: "warning",
  write: false,
});

// A literal `</script` inside the bundle would end the page's script early.
const bundle = result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const template = readFileSync(path.join(here, "index.html"), "utf8");
mkdirSync(dist, { recursive: true });
writeFileSync(path.join(dist, "index.html"), template.replace("<!--BUNDLE-->", () => `<script>${bundle}</script>`));
console.log(`preview written: ${path.relative(root, path.join(dist, "index.html"))} (${Math.round(bundle.length / 1024)} KB bundled)`);
console.log("serve it, then open it in the browser:");
console.log(`  python3 -m http.server 8765 --bind 127.0.0.1 --directory ${path.relative(root, dist)}`);
console.log("  http://127.0.0.1:8765/index.html            all states side by side");
console.log("  http://127.0.0.1:8765/index.html?solo=1     one folded popover, for a tap test");
