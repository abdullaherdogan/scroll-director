import assert from "node:assert/strict";
import { mkdtemp, mkdir, symlink, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const root = fileURLToPath(new URL("../", import.meta.url));
const manifest = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
const archive = process.env.PACKAGE_ARCHIVE ?? path.join(root, `${manifest.name}-${manifest.version}.tgz`);
const consumer = await mkdtemp(path.join(tmpdir(), "scroll-director-consumer-"));
try {
  execFileSync("tar", ["-xzf", archive, "-C", consumer]);
  const modules = path.join(consumer, "node_modules");
  await mkdir(modules);
  await symlink(path.join(consumer, "package"), path.join(modules, "scroll-director"));
  await symlink(path.join(root, "node_modules/react"), path.join(modules, "react"));
  await symlink(path.join(root, "node_modules/@types"), path.join(modules, "@types"));
  await writeFile(path.join(consumer, "package.json"), '{"type":"module"}');
  const require = createRequire(path.join(consumer, "package.json"));
  const library = await import(pathToFileURL(require.resolve("scroll-director")).href);
  const pure = await import(pathToFileURL(require.resolve("scroll-director/timeline")).href);
  const react = await import(pathToFileURL(require.resolve("scroll-director/react")).href);
  assert.equal(typeof library.createDirector, "function");
  assert.equal(typeof react.Director, "object");
  assert.equal(pure.evaluateTimeline(pure.createTimeline([{ id: "a", duration: 1000 }]), .5).sceneProgress, .5);
  assert.ok((await readFile(require.resolve("scroll-director/style.css"), "utf8")).includes(".sd-stage"));
  assert.ok((await readFile(require.resolve("scroll-director/browser"), "utf8")).includes("ScrollDirector"));
  await writeFile(path.join(consumer, "app.tsx"), `
    import {createDirector,createTimeline,evaluateTimeline} from 'scroll-director';
    import {Director,Scene,Camera,Layer} from 'scroll-director/react';
    import type {DirectorHandle} from 'scroll-director/react';
    const frame=evaluateTimeline(createTimeline([{id:'a',duration:1000}]),.5);
    const view=<Director><Scene id="a" duration={1000}><Camera zoom={[1,2]}/><Layer animate={{y:[0,100]}}>Hello</Layer></Scene></Director>;
    let controls:DirectorHandle|null=null;
    void [frame,view,controls,createDirector];
  `);
  execFileSync(process.execPath, [path.join(root, "node_modules/typescript/bin/tsc"), "--noEmit", "--strict", "--skipLibCheck", "--module", "NodeNext", "--target", "ES2022", "--jsx", "react-jsx", path.join(consumer, "app.tsx")], { stdio: "inherit", cwd: consumer });
  console.log("PASS packed package: core/timeline/React imports, CSS/browser exports and consumer TypeScript/JSX declarations");
} finally { await rm(consumer, { recursive: true, force: true }); }
