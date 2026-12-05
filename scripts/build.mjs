import { build } from "esbuild";
import { mkdir, readFile, copyFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
const root = fileURLToPath(new URL("../", import.meta.url));
await mkdir(path.join(root, "dist"), { recursive: true });
execFileSync(process.execPath, [path.join(root, "node_modules/typescript/bin/tsc"), "--emitDeclarationOnly"], { cwd: root, stdio: "inherit" });
await build({
  absWorkingDir: root,
  entryPoints: { index: "src/index.ts", timeline: "src/core/timeline.ts", "react/index": "src/react/index.tsx" },
  outdir: "dist", bundle: true, splitting: false, format: "esm", target: "es2022",
  external: ["react", "react/jsx-runtime"], sourcemap: true,
});
await build({
  absWorkingDir: root, entryPoints: ["src/browser/index.ts"], outfile: "dist/scroll-director.browser.js",
  bundle: true, format: "iife", globalName: "ScrollDirector", target: "es2022", minify: true,
});
await copyFile(path.join(root, "src/style.css"), path.join(root, "dist/scroll-director.css"));
if (!(await readFile(path.join(root, "dist/react/index.js"), "utf8")).startsWith('"use client";')) throw new Error("Missing React client boundary.");
console.log("Built ESM, pure timeline, React client adapter, declarations, CSS and standalone browser bundle.");
