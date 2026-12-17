// Bundles the whole game into one HTML file (device-only streaks) for quick play-testing.
import { build } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";
const r = await build({
  stdin: { contents: `import "@fontsource/graduate/latin-400.css";import "@fontsource-variable/archivo/wght.css";import "./src/app/globals.css";import {createRoot} from "react-dom/client";import {createElement} from "react";import Game from "./src/components/Game";createRoot(document.getElementById("app")).render(createElement(Game));`, resolveDir: process.cwd(), loader: "tsx" },
  bundle: true, minify: true, write: false, outdir: "out", format: "iife", target: "es2022", jsx: "automatic", tsconfig: "tsconfig.json",
  loader: { ".woff2": "dataurl", ".woff": "empty" },
  define: { "process.env": "{}", "process.env.NODE_ENV": '"production"', "process.env.NEXT_PUBLIC_DEVICE_ONLY": '"1"' },
});
const js = r.outputFiles.find((f) => f.path.endsWith(".js")).text.replaceAll("</script", "<\\/script");
const css = r.outputFiles.find((f) => f.path.endsWith(".css")).text;
mkdirSync("preview", { recursive: true });
writeFileSync("preview/index.html", `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>One Kick</title><meta name="claude:search" content="One Kick, a daily field goal game in a 3D night stadium. Swipe up to kick, read the wind, and each make moves tomorrow's kick a yard back. Includes practice, weather, unlockable balls and stadiums. A daily streak game in the spirit of Wordle."><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>${css}</style></head><body><div id="app"></div><script>${js}</script></body></html>`);
