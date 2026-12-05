import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = path.join(root, "website/dist");
const artifacts = path.join(root, "artifacts/website");
const base = "/a-custom-repository/";
const origin = "https://pages.test";
const errors = [], escaped = [], missing = [];
const manifest = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
await mkdir(artifacts, { recursive: true });
for (const name of [`scroll-director-browser-${manifest.version}.zip`, "scroll-director-source.zip"]) {
  execFileSync("unzip", ["-tq", path.join(output, "downloads", name)]);
}
const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browser = await chromium.launch({ headless: true, ...(existsSync(chrome) ? { executablePath: chrome } : {}) });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, permissions: ["clipboard-read", "clipboard-write"] });
await context.route("**/*", async route => {
  const url = new URL(route.request().url());
  if (url.origin !== origin || !url.pathname.startsWith(base)) {
    escaped.push(url.href); return route.abort();
  }
  let relative = decodeURIComponent(url.pathname.slice(base.length));
  if (!relative || relative.endsWith("/")) relative += "index.html";
  const filename = path.resolve(output, relative);
  if (!filename.startsWith(`${output}${path.sep}`)) { escaped.push(url.href); return route.abort(); }
  try {
    const body = await readFile(filename);
    const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".json": "application/json", ".zip": "application/zip", ".tgz": "application/gzip", ".txt": "text/plain" };
    await route.fulfill({ body, contentType: types[path.extname(filename)] ?? "application/octet-stream" });
  } catch { missing.push(url.href); await route.fulfill({ status: 404, body: "Missing website asset" }); }
});
const page = await context.newPage();
page.on("pageerror", error => errors.push(error.message));
const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
async function navigate(file = "") { await page.goto(`${origin}${base}${file}`);await settle(); }
async function scrub(value) { await page.locator('.preview-range').evaluate((el,value)=>{el.value=String(value);el.dispatchEvent(new Event('input',{bubbles:true}));},value);await settle(); }
async function test(name, run) { await run();console.log(`PASS website: ${name}`); }

try {
  await navigate();
  await test("native page scrolling plays and reverses the home story under the Pages subpath", async () => {
    assert.match(await page.title(), /ScrollDirector/);
    const stage = page.locator('.story-stage');
    const opening = page.locator('#opening');
    const layers = page.locator('#layers');
    const codeScene = page.locator('#scene-code');
    const storyProgress = page.locator('.story-progress');
    assert.equal(await stage.evaluate(el => getComputedStyle(el).position), 'sticky');
    assert.ok(await opening.locator('img').evaluate(img => img.complete && img.naturalWidth));
    await page.screenshot({ path: path.join(artifacts, 'home-desktop.png') });

    await page.mouse.wheel(0, 320);
    await page.waitForFunction(() => document.querySelector('.story-progress').value > 0);
    assert.ok(await page.evaluate(() => scrollY) > 0);
    assert.match(await opening.locator('[data-sd-world]').evaluate(el => el.style.transform), /scale\(1\.0[1-9]/);

    await page.locator('[data-story-jump="layers"]').click();
    await settle();
    assert.equal(await layers.getAttribute('aria-hidden'), 'false');
    const layerStart = await page.evaluate(() => scrollY);
    const readTransforms = () => layers.locator('.story-plate-layer').evaluateAll(els => els.map(el => el.style.transform));
    const readCenters = () => layers.locator('.story-plate-layer').evaluateAll(els => els.map(el => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2 };
    }));
    const initial = await readTransforms();
    const [skyStart, mountainStart, shoreStart] = await readCenters();
    await page.screenshot({ path: path.join(artifacts, 'home-layers-start.png') });
    const scrollTo = async y => { await page.evaluate(y => window.scrollTo(0, y), y); await settle(); };
    await scrollTo(layerStart + 350);
    const moved = await readTransforms();
    assert.notDeepEqual(moved, initial);
    assert.equal(new Set(moved).size, 3);
    await scrollTo(layerStart + 740);
    const [skyOpen, mountainOpen, shoreOpen] = await readCenters();
    assert.ok(skyOpen.x < skyStart.x && skyOpen.y < skyStart.y, 'Sky should move up and left');
    assert.ok(mountainOpen.x > mountainStart.x, 'Mountain should move right');
    assert.ok(shoreOpen.y > shoreStart.y, 'Shore should move down');
    await page.screenshot({ path: path.join(artifacts, 'home-layers.png') });
    await scrollTo(layerStart);
    assert.deepEqual(await readTransforms(), initial);
    await scrollTo(layerStart + 350);
    assert.deepEqual(await readTransforms(), moved);

    await page.locator('[data-story-jump="scene-code"]').click();
    await settle();
    assert.equal(await codeScene.getAttribute('aria-hidden'), 'false');
    const codeStart = await page.evaluate(() => scrollY);
    await scrollTo(codeStart - 140);
    assert.match(await codeScene.evaluate(el => el.style.clipPath), /^inset\(/);
    await scrollTo(codeStart + 155);
    await page.screenshot({ path: path.join(artifacts, 'home-scene-code.png') });
    await codeScene.getByRole('link', { name: 'See the starter code' }).click();
    await settle();
    assert.equal(await storyProgress.evaluate(el => el.value), 1);
    assert.equal(new URL(page.url()).hash, '#quick-start');

    await page.locator('.brand').click();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await navigate();
    assert.equal(await stage.evaluate(el => getComputedStyle(el).position), 'relative');
    assert.equal(await stage.locator('.sd-scene[inert]').count(), 0);
    assert.equal(await storyProgress.isVisible(), false);
    assert.equal(await opening.locator('[data-sd-world]').evaluate(el => el.style.transform), 'none');
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    const storyScript = '**/story.js';
    const skipStoryScript = route => route.abort();
    await page.route(storyScript, skipStoryScript);
    await navigate();
    for (const scene of [opening, layers, codeScene]) {
      assert.ok(await scene.getByRole('heading').isVisible());
      assert.ok((await scene.boundingBox()).height > 0);
    }
    assert.equal(await storyProgress.isVisible(), false);
    await page.unroute(storyScript, skipStoryScript);

    await navigate('index.html#layers');
    await page.waitForFunction(() => document.querySelector('#layers').getAttribute('aria-hidden') === 'false');
    await navigate();
  });
  await test("framework tabs, keyboard navigation and clipboard provide matching code", async () => {
    for (const type of ['javascript','nextjs','html','react']) {
      await page.locator(`[data-snippet="${type}"]`).click();
      await page.waitForFunction(type=>document.querySelector(`[data-snippet="${type}"]`).getAttribute('aria-selected')==='true',type);
      const code = await page.locator('#quick-code').textContent();
      assert.match(code, /scroll-director/);
      if(type==='nextjs')assert.match(code, /"use client"/);
      if(type==='html')assert.match(code, /<script src=/);
      await page.locator('[data-copy-code="quick-code"]').click();
      await page.waitForFunction(()=>document.querySelector('[data-copy-code="quick-code"]').textContent==='Copied');
      assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),code);
    }
    await page.locator('[data-snippet="react"]').focus();await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('[data-snippet="javascript"]').getAttribute('aria-selected'),'true');
  });
  await test("all local links and downloadable archive URLs resolve", async () => {
    for(const file of ['index.html','guide.html','examples.html','reference.html']) {
      await navigate(file);
      const failures = await page.evaluate(async()=>{
        const urls=[...new Set([...document.querySelectorAll('a[href]')].map(a=>a.href))].filter(url=>new URL(url).origin===location.origin);
        return (await Promise.all(urls.map(async url=>{
          const target=new URL(url);const hash=target.hash;target.hash='';
          const response=await fetch(target);if(!response.ok)return url;
          if(hash && response.headers.get('content-type').includes('text/html')){
            const doc=new DOMParser().parseFromString(await response.text(),'text/html');
            if(!doc.getElementById(decodeURIComponent(hash.slice(1))))return url;
          }
          return null;
        }))).filter(Boolean);
      });
      assert.deepEqual(failures,[]);
    }
    const archive = await page.evaluate(async version=>{const r=await fetch(`./downloads/scroll-director-${version}.tgz`);const b=new Uint8Array(await r.arrayBuffer());return [...b.slice(0,2)];},manifest.version);
    assert.deepEqual(archive,[31,139]);
  });
  await test("example presets, all transitions and reduced-motion layout are functional", async () => {
    await navigate('examples.html?example=camera');
    await page.waitForFunction(()=>document.querySelector('[data-example="camera"]').getAttribute('aria-selected')==='true');
    await scrub(30);
    assert.match(await page.locator('.sd-world').first().getAttribute('style'), /scale\(1\.21875/);
    for(const example of ['parallax','camera','transitions','text']) {
      await page.locator(`[data-example="${example}"]`).click();
      await page.waitForFunction(example=>document.querySelector(`[data-example="${example}"]`).getAttribute('aria-selected')==='true',example);
      assert.match(await page.locator('#example-code').textContent(), example==='text'?/line-one/:example==='transitions'?/transition/:example==='camera'?/zoom/:/depth/);
      await scrub(25);
    }
    await page.locator('[data-example="transitions"]').click();
    for(const type of ['cut','fade','dissolve','zoom','mask','blur']) {
      await page.locator('.preview-transition').selectOption(type);await scrub(54);
      assert.ok(Number.parseInt(await page.locator('.preview-card output').textContent(),10)>=53);
      assert.ok((await page.locator('#example-code').textContent()).includes(`"${type}"`));
    }
    await page.locator('[data-example="text"]').click();await settle();
    await scrub(10);
    await page.screenshot({ path: path.join(artifacts,'examples-desktop.png'), fullPage: true });
    await page.locator('#reduced-motion').check();await settle();
    assert.equal(await page.locator('.preview-card').getAttribute('data-static'),'true');
    assert.equal(await page.locator('.sd-stage').evaluate(el=>getComputedStyle(el).position),'relative');
    assert.equal(await page.locator('.preview-text-line').count(),3);
    assert.equal(await page.locator('.sd-scene[inert]').count(),0);
    await page.locator('#reduced-motion').uncheck();await settle();
  });
  await test("documentation, mobile navigation and layout remain usable at small widths", async () => {
    for(const width of [320,390,768]) {
      await page.setViewportSize({width,height:844});
      for(const file of ['index.html','guide.html','examples.html','reference.html']) {
        await navigate(file);
        const overflow=await page.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth,elements:[...document.querySelectorAll('body *')].filter(el=>{const r=el.getBoundingClientRect();return r.right>innerWidth+1 && getComputedStyle(el).position!=='absolute';}).slice(0,12).map(el=>({tag:el.tagName,class:el.className,right:el.getBoundingClientRect().right}))}));
        assert.equal(overflow.width<=overflow.viewport,true,`${file} overflows at ${width}px: ${JSON.stringify(overflow)}`);
      }
    }
    await page.setViewportSize({width:390,height:844});await navigate();
    await page.locator('.menu-toggle').click();assert.equal(await page.locator('.menu-toggle').getAttribute('aria-expanded'),'true');
    await page.keyboard.press('Escape');assert.equal(await page.locator('.menu-toggle').getAttribute('aria-expanded'),'false');
    await page.screenshot({path:path.join(artifacts,'home-mobile.png')});
    await page.locator('[data-story-jump="layers"]').click();
    await settle();
    await page.evaluate(() => window.scrollBy(0, 740));
    await settle();
    await page.screenshot({path:path.join(artifacts,'home-layers-mobile.png')});
    await page.setViewportSize({width:320,height:568});
    await navigate('index.html#scene-code');
    const textBottom = await page.locator('.story-code-copy').evaluate(el => el.getBoundingClientRect().bottom);
    const codeTop = await page.locator('.story-typed-layer').evaluate(el => el.getBoundingClientRect().top);
    assert.ok(textBottom < codeTop, 'Scene copy and code overlap on a short mobile viewport');
    await page.setViewportSize({width:390,height:844});
    await navigate('reference.html');await page.screenshot({path:path.join(artifacts,'reference-mobile.png')});
    await page.emulateMedia({reducedMotion:'reduce'});await navigate('examples.html');
    assert.equal(await page.locator('.sd-stage').evaluate(el=>getComputedStyle(el).position),'relative');
    await page.emulateMedia({reducedMotion:'no-preference'});
  });
  await test("the separate full-scroll demo loads its library and assets from the Pages subpath", async () => {
    await navigate('demo/index.html');
    await page.locator('#scrubber').evaluate(el=>{el.value='60';el.dispatchEvent(new Event('input',{bubbles:true}));});await settle();
    assert.equal(await page.locator('#progress').textContent(),'60%');
    await page.locator('#reset').click();await settle();
    assert.equal(await page.locator('#progress').textContent(),'0%');
  });
  assert.deepEqual(errors,[],'Uncaught website exceptions');
  assert.deepEqual(escaped,[],'Requests escaped the GitHub Pages base path');
  assert.deepEqual(missing,[],'Missing website assets');
} finally {await browser.close();}
console.log('Website checks passed without starting an HTTP or application server.');
