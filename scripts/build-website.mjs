import { cp, copyFile, mkdir, readFile, writeFile, rm, mkdtemp } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import path from "node:path";
import { snippets, exampleContent } from "../website/content.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = path.join(root, "website/dist");
const manifest = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
// Fail before replacing a previous website when the library has not been built.
await readFile(path.join(root, "dist/scroll-director.browser.js"));
const metadataUrl = typeof manifest.repository === "string" ? manifest.repository : manifest.repository?.url;
const configured = process.env.SCROLL_DIRECTOR_REPOSITORY ?? process.env.GITHUB_REPOSITORY ?? metadataUrl ?? "";
const repository = configured.replace(/^git\+/, "").replace(/^https:\/\/github\.com\//, "").replace(/\.git$/, "").replace(/\/$/, "");
if (repository && !/^[\w.-]+\/[\w.-]+$/.test(repository)) throw new Error("Repository must be owner/name or an HTTPS GitHub repository URL.");
const sourceUrl = repository ? `https://github.com/${repository}` : "./downloads/scroll-director-source.zip";
const sourceLabel = repository ? "GitHub" : "Source code";
const escape = value => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
await rm(output, { recursive: true, force: true });
for (const name of ["assets", "lib", "downloads", "demo"]) await mkdir(path.join(output, name), { recursive: true });
await cp(path.join(root, "dist"), path.join(output, "lib"), { recursive: true });
for (const name of ["styles.css", "app.js", "story.css", "story.js"]) await copyFile(path.join(root, "website", name), path.join(output, name));
for (const name of ["ridge-back.svg", "ridge-mid.svg", "ridge-front.svg"]) await copyFile(path.join(root, "demo", name), path.join(output, "assets", name));
await cp(path.join(root, "website/assets"), path.join(output, "assets"), { recursive: true });
await copyFile(path.join(root, "LICENSE"), path.join(output, "LICENSE.txt"));
await writeFile(path.join(output, ".nojekyll"), "");
await writeFile(path.join(output, "content.json"), JSON.stringify({ snippets, examples: exampleContent }, null, 2));
const layout = await readFile(path.join(root, "website/layout.html"), "utf8");
const pages = [
  ["index", "ScrollDirector — Scroll is the timeline", "A scroll-driven website built with ScrollDirector. Compose scenes, cameras and parallax layers with a small TypeScript library."],
  ["guide", "Getting started — ScrollDirector", "Install ScrollDirector and build your first scroll-driven story. Learn scenes, timing, cameras, layers, navigation and reduced motion."],
  ["examples", "Examples — ScrollDirector", "Try live ScrollDirector examples for parallax layers, camera movement, scene transitions and text sequencing. Copy the settings behind each preview."],
  ["reference", "API reference — ScrollDirector", "The ScrollDirector API: Director, Scene, Camera, Layer, numeric keyframes, transitions, navigation and the pure timeline engine."],
];
for (const [page, title, description] of pages) {
  const content = await readFile(path.join(root, "website/pages", `${page}.html`), "utf8");
  const nav = [["guide", "Docs"], ["examples", "Examples"], ["reference", "API reference"]].map(([id, label]) => `<a href="./${id}.html"${page === id ? ' aria-current="page"' : ""}>${label}</a>`).join("");
  const tokens = {
    TITLE: escape(title), DESCRIPTION: escape(description), PAGE: page, NAV: nav,
    THEME_COLOR: page === "index" ? "#151613" : "#ffffff",
    ENGINE_STYLE: page === "index" ? "" : '<link rel="stylesheet" href="./lib/scroll-director.css" />',
    PAGE_STYLE: page === "index" ? '<link rel="stylesheet" href="./story.css" />' : "",
    PAGE_SCRIPT: page === "index" ? '<script src="./story.js" defer></script>' : "",
    SOURCE_URL: escape(sourceUrl), SOURCE_LABEL: sourceLabel, VERSION: manifest.version,
    QUICKSTART: escape(snippets.react.code), SNIPPET_NOTE: escape(snippets.react.note),
    VANILLA: escape(snippets.javascript.code), EXAMPLE_CODE: escape(exampleContent.parallax.code),
  };
  let html = layout.replace("{{CONTENT}}", content);
  html = html.replace(/\{\{([A-Z_]+)\}\}/g, (_, key) => {
    if (!(key in tokens)) throw new Error(`Unknown website template token: ${key}`);
    return tokens[key];
  });
  await writeFile(path.join(output, `${page}.html`), html);
}

// Preserve the original long-form story as a separate full-scroll example.
let demo = await readFile(path.join(root, "demo/showcase.html"), "utf8");
demo = demo.replaceAll("../dist/", "../lib/").replace('href="../README.md"', 'href="../guide.html"');
await writeFile(path.join(output, "demo/index.html"), demo);
for (const name of ["app.js", "favicon.svg", "ridge-back.svg", "ridge-mid.svg", "ridge-front.svg"]) await copyFile(path.join(root, "demo", name), path.join(output, "demo", name));
const demoStyles = (await readFile(path.join(root, "demo/style.css"), "utf8")).replace(/^@import[^;]+;\s*/m, "");
await writeFile(path.join(output, "demo/style.css"), demoStyles);

const temporary = await mkdtemp(path.join(tmpdir(), "scroll-director-website-"));
try {
  // npm-compatible tarball, from the same explicit package file list as package.json.
  const packageRoot = path.join(temporary, "package");
  await mkdir(packageRoot);
  for (const name of ["package.json", ...manifest.files]) await cp(path.join(root, name), path.join(packageRoot, name), { recursive: true });
  execFileSync("tar", ["-czf", path.join(output, "downloads", `${manifest.name}-${manifest.version}.tgz`), "-C", temporary, "package"]);

  const browserRoot = path.join(temporary, "browser");
  await mkdir(path.join(browserRoot, "lib"), { recursive: true });
  for (const name of ["scroll-director.browser.js", "scroll-director.css"]) await copyFile(path.join(root, "dist", name), path.join(browserRoot, "lib", name));
  await copyFile(path.join(root, "LICENSE"), path.join(browserRoot, "LICENSE.txt"));
  await mkdir(path.join(browserRoot, "assets"));
  for (const name of ["ridge-back.svg", "ridge-front.svg"]) {
    await copyFile(path.join(output, "assets", name), path.join(browserRoot, "assets", name));
  }
  await writeFile(path.join(browserRoot, "index.html"), standaloneExample());
  await writeFile(path.join(browserRoot, "README.txt"), "ScrollDirector browser example\n\nServe this directory using your existing static HTTP server. No build or installation is needed. Keep index.html, lib/ and assets/ together. Duration is scroll distance in CSS pixels.\n\nMIT licensed.\n");
  execFileSync("zip", ["-q", "-r", path.join(output, "downloads", `scroll-director-browser-${manifest.version}.zip`), "."], { cwd: browserRoot });

  const source = path.join(temporary, "source");
  await mkdir(source);
  for (const name of ["src", "scripts", "tests", "docs", "examples", "skills", "demo", "website", ".github", ".gitignore", ".nvmrc", "package.json", "package-lock.json", "tsconfig.json", "README.md", "README.tr.md", "LICENSE", "index.html"]) {
    await cp(path.join(root, name), path.join(source, name), { recursive: true, filter: file => !file.startsWith(path.join(root, "website/dist")) });
  }
  execFileSync("zip", ["-q", "-r", path.join(output, "downloads", "scroll-director-source.zip"), "."], { cwd: source });
} finally { await rm(temporary, { recursive: true, force: true }); }

console.log(`Built website/dist/ with four pages, live examples, full demo and downloadable packages.${repository ? ` Repository: ${repository}.` : " GitHub repository can be configured later."}`);

function standaloneExample() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ScrollDirector — Browser example</title><link rel="stylesheet" href="./lib/scroll-director.css"><style>
  body{margin:0;font:16px/1.6 Arial,sans-serif;color:#193a2d}header,footer{padding:40px max(7vw,20px)}h1,h2{line-height:1.15}#intro{background:#dbe5d6}#next{background:#243b61;color:white}.ridge{position:absolute;width:120%;max-width:none;height:100%;left:-10%;bottom:-25%}.copy{position:absolute;left:8%;top:20%;max-width:80%}.copy h2{font-size:clamp(36px,7vw,80px);margin:0 0 15px}.sd-director[data-sd-reduced="true"] .ridge{display:none}.sd-director[data-sd-reduced="true"] .copy{position:relative;left:auto;top:auto;padding:40px}
  </style></head><body><header><h1>ScrollDirector</h1><p>Scroll down to move through two scenes. Scroll up to rewind.</p></header><main id="story"><section id="intro"><img class="ridge far" src="./assets/ridge-back.svg" alt=""><img class="ridge near" src="./assets/ridge-front.svg" alt=""><div class="copy"><h2>A new perspective.</h2><p>Independent layers, connected to your scroll.</p></div></section><section id="next"><div class="copy"><h2>Keep the story moving.</h2><p>This is a regular HTML page. The browser controls the scrolling.</p></div></section></main><footer><p>End of the story. MIT licensed.</p></footer><script src="./lib/scroll-director.browser.js"></script><script>
  const director=ScrollDirector.createDirector(document.querySelector('#story'),{scenes:[
    {id:'intro',element:'#intro',duration:1600,camera:{zoom:[1,1.15]},layers:[{id:'far',element:'.far',depth:.1},{id:'near',element:'.near',depth:.8},{id:'copy',element:'.copy',animate:{y:[0,-60]}}]},
    {id:'chapter-two',element:'#next',duration:1200,transition:'dissolve',layers:[{id:'copy',element:'.copy',animate:{y:[30,0],opacity:[0,1]}}]}
  ]});
  // Call director.destroy() when removing the story from an application.
  </script></body></html>`;
}
