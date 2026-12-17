// Bundles the game into public/play.js and play.css, which the page on the public address (web/public/index.html) loads.
// That page never changes, so a push to GitHub updates both addresses.
import { build } from "esbuild";
import { mkdirSync } from "node:fs";
const api = process.env.ONEKICK_API ?? "https://onekick-three.vercel.app";
mkdirSync("public", { recursive: true });
await build({
  stdin: { contents: `import "@fontsource/graduate/latin-400.css";import "@fontsource-variable/archivo/wght.css";import "./src/app/globals.css";import {createRoot} from "react-dom/client";import {createElement} from "react";import Game from "./src/components/Game";createRoot(document.getElementById("app")).render(createElement(Game));`, resolveDir: process.cwd(), loader: "tsx" },
  bundle: true, minify: true, outfile: "public/play.js", format: "iife", target: "es2022", jsx: "automatic", tsconfig: "tsconfig.json",
  loader: { ".woff2": "dataurl", ".woff": "empty" },
  define: { "process.env": "{}", "process.env.NODE_ENV": '"production"', "process.env.NEXT_PUBLIC_DEVICE_ONLY": '""', "process.env.NEXT_PUBLIC_API": JSON.stringify(api) },
});
