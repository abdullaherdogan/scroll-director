import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, firefox, webkit } from "playwright";
import { build } from "esbuild";
import React from "react";
import { renderToString } from "react-dom/server";
import { Director, Scene, Layer, Camera } from "../dist/react/index.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const engine = process.env.BROWSER ?? "chromium";
const artifacts = path.join(root, "artifacts", engine);
await mkdir(artifacts, { recursive: true });
const ssr = renderToString(React.createElement(Director, null,
  React.createElement(Scene, { id: "ssr", duration: 1000 }, React.createElement(Camera, { zoom: [1, 2] }), React.createElement(Layer, null, "Readable on the server"))));
assert.match(ssr, /Readable on the server/);
console.log("PASS React imports and renders on the server without browser globals");

const fixture = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/dist/scroll-director.css"><style>body{margin:0}header{height:150px}footer{height:1000px}.art{height:100%;background:#9caa91}#b{background:#243d37;color:white}button{margin:30px}</style><header>Before</header><main id="film" style="--test:1"><section id="a"><div class="art" id="mountain"><button id="first">First</button></div></section><section id="b"><div id="title"><button id="second">Second</button></div></section></main><footer>After</footer><script src="/dist/scroll-director.browser.js"></script><script>window.original=film.outerHTML;window.settings={height:600,scenes:[{id:'a',element:'#a',duration:1000,camera:{zoom:[1,1.2]},layers:[{id:'mountain',element:'#mountain',depth:.5,animate:{x:[0,100],opacity:[1,.8]}}]},{id:'b',element:'#b',duration:900,transition:{type:'dissolve',duration:400},layers:[{id:'title',element:'#title',animate:{y:[50,0]}}]}]};window.director=ScrollDirector.createDirector(film,settings)</script>`;
const reactBundle = (await build({
  absWorkingDir: root, stdin: { contents: `
    import React,{StrictMode,useState} from 'react'; import {createRoot} from 'react-dom/client';
    import {Director,Scene,Camera,Layer} from './src/react/index.tsx';
    window.ref=React.createRef(); window.updates=0; window.changes=0;
    function App(){const [count,setCount]=useState(0);const [zoom,setZoom]=useState(1.4);const [show,setShow]=useState(true);const [empty,setEmpty]=useState(false);
    window.rerender=()=>setCount(c=>c+1);window.changeCamera=()=>setZoom(2);window.hideScene=()=>setShow(false);window.empty=()=>setEmpty(true);
    return <Director ref={window.ref} height={500} onUpdate={()=>window.updates++} onSceneChange={()=>window.changes++}>
      {!empty && <Scene id="react-a" duration={1000}><Camera zoom={[1,zoom]}/><Layer id="react-layer" animate={{y:[0,-100]}}><h1>React scene {count}</h1></Layer></Scene>}
      {!empty && show && <Scene id="react-b" duration={1000} transition="mask"><Layer><button>Destination</button></Layer></Scene>}
    </Director>};window.reactRoot=createRoot(document.querySelector('#react'));window.reactRoot.render(<StrictMode><App/></StrictMode>);
  `, resolveDir: root, loader: "tsx" }, bundle: true, write: false, format: "iife", define: { "process.env.NODE_ENV": '"development"' },
})).outputFiles[0].text;

if (!["chromium", "firefox", "webkit"].includes(engine)) throw new Error(`Unknown BROWSER: ${engine}`);
const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browser = await ({ chromium, firefox, webkit })[engine].launch({ headless: true, ...(engine === "chromium" && existsSync(chrome) ? { executablePath: chrome } : {}) });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const errors = [];
const page = await context.newPage();
page.on("pageerror", error => errors.push(error.message));
await context.route("https://director.test/**", async route => {
  const pathname = decodeURIComponent(new URL(route.request().url()).pathname);
  if (pathname === "/fixture") return route.fulfill({ contentType: "text/html", body: fixture });
  if (pathname === "/react") return route.fulfill({ contentType: "text/html", body: '<link rel="stylesheet" href="/dist/scroll-director.css"><style>body{margin:0}footer{height:1000px}</style><div id="react"></div><footer></footer><script src="/react.js"></script>' });
  if (pathname === "/react.js") return route.fulfill({ contentType: "text/javascript", body: reactBundle });
  const filename = path.resolve(root, `.${pathname === "/" ? "/index.html" : pathname}`);
  if (!filename.startsWith(root)) return route.fulfill({ status: 403, body: "Forbidden" });
  try {
    const body = await readFile(filename);
    const contentType = filename.endsWith(".js") ? "text/javascript" : filename.endsWith(".css") ? "text/css" : filename.endsWith(".svg") ? "image/svg+xml" : "text/html";
    await route.fulfill({ body, contentType });
  } catch { await route.fulfill({ status: 404, body: "Missing fixture" }); }
});
const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const seek = async p => { await page.evaluate(p => director.seek(p), p); await settle(); };
const signature = () => page.evaluate(() => [...film.querySelectorAll('.sd-scene,.sd-world,.sd-layer')].map(el => [el.getAttribute('style'),el.inert,el.getAttribute('aria-hidden')]));
async function test(name, run) { await run(); console.log(`PASS ${name}`); }

try {
  await page.goto("https://director.test/fixture"); await settle();
  await test("native scroll drives progress, camera and depth; reverse and skip reproduce exact frames", async () => {
    const samples = new Map();
    for (const p of [0, .1, .3, .45, .5, .6, .8, 1]) { await seek(p); samples.set(p, await signature()); }
    for (const p of [1, .8, .6, .5, .45, .3, .1, 0, .8, .3]) { await seek(p); assert.deepEqual(await signature(), samples.get(p)); }
    await seek(.3);
    assert.equal(await page.evaluate(() => scrollY), 150 + .3 * 2300);
    assert.match(await page.locator("#a .sd-world").getAttribute("style"), /scale\(1\.138/);
    await page.screenshot({ path: path.join(artifacts, "runtime.png") });
  });
  await test("inactive scenes are inert and hidden; navigation and snapshots are safe", async () => {
    await seek(0);
    assert.equal(await page.locator("#b").evaluate(el => el.inert), true);
    assert.equal(await page.locator("#b").getAttribute("aria-hidden"), "true");
    await page.evaluate(() => { const snapshot=director.getSnapshot();snapshot.sceneId='corrupted';snapshot.scenes[0].opacity=0;director.goTo('b',{progress:.5}); });
    await settle();
    assert.equal(await page.evaluate(() => director.getSnapshot().sceneId), "b");
    assert.equal(await page.locator("#a").evaluate(el => el.inert), true);
    assert.equal(await page.locator("#b").evaluate(el => el.inert), false);
    const result = await page.evaluate(() => { let n=0;const off=director.on('update',()=>n++);director.refresh();off();director.refresh();return n; });
    assert.equal(result, 1);
  });
  await test("reload at depth, resize and layout changes retain the scroll-derived frame", async () => {
    await seek(.8); await page.reload(); await settle();
    assert.ok(Math.abs(await page.evaluate(() => director.getSnapshot().progress) - .8) < .002);
    await page.setViewportSize({ width: 390, height: 844 }); await settle();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.evaluate(() => { document.querySelector('header').style.height='250px'; }); await settle();
    const result = await page.evaluate(() => ({progress:director.getSnapshot().progress,y:scrollY,top:film.getBoundingClientRect().top+scrollY}));
    // Scroll anchoring may also move scrollY. The timeline follows the resulting position.
    assert.equal(result.top, 250);
    assert.ok(Math.abs(result.progress - (result.y - result.top) / 2300) < .002, JSON.stringify(result));
  });
  await test("reduced motion exposes every scene in normal flow and responds to media changes", async () => {
    await page.emulateMedia({ reducedMotion: "reduce" }); await settle();
    assert.equal(await page.locator(".sd-stage").evaluate(el => getComputedStyle(el).position), "relative");
    for (const id of ["a", "b"]) { assert.equal(await page.locator(`#${id}`).evaluate(el => el.inert), false); assert.equal(await page.locator(`#${id}`).getAttribute("aria-hidden"), "false"); }
    assert.equal(await page.locator(".sd-layer").first().evaluate(el => getComputedStyle(el).transform), "none");
    await page.emulateMedia({ reducedMotion: "no-preference" }); await settle();
    assert.equal(await page.locator(".sd-stage").evaluate(el => getComputedStyle(el).position), "sticky");
  });
  await test("destroy is repeatable, restores authored DOM and permits remount; invalid input changes nothing", async () => {
    const result = await page.evaluate(() => {
      // Empty style attributes have the same authored inline-style state as absence.
      const canonical = html => { const template=document.createElement('template');template.innerHTML=html;template.content.querySelectorAll('[style]').forEach(el=>{if(!el.getAttribute('style').trim())el.removeAttribute('style');});return template.innerHTML; };
      director.destroy(); director.destroy();
      const restored = canonical(film.outerHTML) === canonical(original);
      const before=film.outerHTML;let rejected=false;
      try { ScrollDirector.createDirector(film,{scenes:[{id:'bad',duration:1000,element:'#missing'}]}); } catch { rejected=true; }
      const unchanged=before===film.outerHTML;
      director=ScrollDirector.createDirector(film,settings);director.destroy();
      return {restored,rejected,unchanged,remounted:canonical(film.outerHTML)===canonical(original),html:film.outerHTML};
    });
    assert.equal(result.remounted,true,result.html);
    assert.deepEqual({restored:result.restored,rejected:result.rejected,unchanged:result.unchanged}, { restored: true, rejected: true, unchanged: true });
  });
  await test("nested scroller uses its own coordinates and keeps the window stationary", async () => {
    await page.evaluate(() => {
      scrollTo(0,0);const box=document.createElement('div');box.id='scroller';box.style.cssText='height:400px;overflow:auto;border:7px solid black';
      film.before(box);box.innerHTML='<div style="height:90px"></div>';box.append(film);const foot=document.createElement('div');foot.style.height='600px';box.append(foot);
      window.director=ScrollDirector.createDirector(film,{...settings,height:400,scroller:box});director.seek(.5);
    }); await settle();
    assert.equal(await page.evaluate(() => document.querySelector('#scroller').scrollTop), 90 + 1150);
    assert.equal(await page.evaluate(() => scrollY), 0);
    assert.ok(Math.abs(await page.evaluate(() => director.getSnapshot().progress) - .5) < .001);
  });
  await page.goto("https://director.test/react");
  await page.waitForFunction(() => window.ref?.current?.getSnapshot()); await settle();
  await test("React Strict Mode, callback updates, dynamic camera, scene removal and cleanup", async () => {
    assert.equal(await page.locator(".sd-stage").count(), 1);
    await page.evaluate(() => {ref.current.goTo('react-a',{progress:.5});window.originalLayer=document.querySelector('#react-layer');}); await settle();
    await page.evaluate(() => rerender()); await settle();
    assert.equal(await page.evaluate(() => document.querySelector('#react-layer')===originalLayer), true);
    assert.equal(await page.evaluate(() => ref.current.getSnapshot().sceneProgress), .5);
    await page.evaluate(() => changeCamera()); await settle();
    assert.match(await page.locator("#react-a .sd-world").getAttribute("style"), /scale\(1\.5\)/);
    await page.evaluate(() => hideScene()); await settle();
    assert.equal(await page.locator(".sd-scene").count(), 1);
    assert.equal(await page.evaluate(() => ref.current.getSnapshot().sceneId), "react-a");
    await page.evaluate(() => empty()); await settle();
    assert.equal(await page.evaluate(() => ref.current.getSnapshot()), null);
    await page.evaluate(() => reactRoot.unmount()); await settle();
    assert.equal(await page.locator(".sd-director").count(), 0);
  });
  await test("the demo uses the real runtime, slider, transition selector and responsive layout", async () => {
    await page.goto("https://director.test/demo/showcase.html"); await settle();
    await page.screenshot({ path: path.join(artifacts, "demo-top.png") });
    await page.locator("#scrubber").evaluate(el => { el.value="60";el.dispatchEvent(new Event('input',{bubbles:true})); }); await settle();
    assert.ok(await page.locator("#progress").textContent() !== "0%");
    await page.locator("#transition").selectOption("mask"); await settle();
    await page.locator("#reset").click(); await settle();
    assert.equal(await page.locator("#progress").textContent(), "0%");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: path.join(artifacts, "demo-mobile.png") });
    await page.setViewportSize({ width: 1440, height: 1000 }); await settle();
    await page.evaluate(() => window.story.goTo('arrival',{progress:.35})); await settle();
    await page.screenshot({ path: path.join(artifacts, "demo-desktop.png") });
  });
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
console.log(`All ${engine} browser checks passed. No HTTP or application server was started.`);
