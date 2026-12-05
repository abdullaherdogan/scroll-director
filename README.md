# ScrollDirector

Direct cinematic scroll stories with **scenes, cameras and layers**. A dependency-free TypeScript engine, an optional React/Next.js adapter, and a standalone browser script share one deterministic timeline.

**Local development preview, version 0.1.0. This project has not been published to npm.** `scroll-director` is the intended package name; a registry lookup is not a name reservation.

[Türkçe](README.tr.md) · [Architecture](docs/architecture.md) · [React example](examples/react/Story.tsx) · [Website](website/README.md) · [Browser demo](demo/showcase.html)

For coding assistants, point them to the [ScrollDirector skill](skills/scroll-director/SKILL.md). It ships in the npm archive at `node_modules/scroll-director/skills/scroll-director/SKILL.md`.

## Local setup

```sh
npm install
npm run check
```

These commands do not start an application or HTTP server. Open `demo/showcase.html` through your existing static server **after building** for the full-scroll demo. It uses the real browser bundle, native scrolling, a timeline scrubber and six selectable transitions. Its original SVG landscape has separate parallax layers; no video is played.

For the introduction/documentation website, run `npm run website:build` after the library build. Open the root `index.html` or `website/dist/index.html` through your existing server. The GitHub Pages workflow and configuration are documented in [website/README.md](website/README.md).

For a local consumer:

```sh
npm pack
# In your application, use the actual path to this generated archive:
npm install /path/to/scroll-director-0.1.0.tgz
```

The following imports work from that locally installed package. No public release is required for development.

## React / Next.js

```tsx
"use client";

import { Director, Scene, Layer, Camera } from "scroll-director/react";
import "scroll-director/style.css";

export default function Story() {
  return <Director>
    <Scene id="arrival" duration={2000}>
      <Camera zoom={[1, 1.2]} rotate={[0, 3]} />
      <Layer depth={0.1}><img src="/sky.png" alt="" /></Layer>
      <Layer depth={0.5}><img src="/mountains.png" alt="" /></Layer>
      <Layer animate={{ opacity: [1, 0], y: [0, -100] }}>
        <h1>Discover the world</h1>
      </Layer>
    </Scene>
    <Scene id="journey" duration={1500} transition="dissolve">
      <Layer><h2>A new adventure</h2></Layer>
    </Scene>
  </Director>;
}
```

`Scene` components must be direct children of `Director`'s stage (fragments are fine). Layers and a single camera can be nested inside each scene. Scene and layer ids are generated when omitted; supply scene ids for navigation. Layer ids only need to be unique within their scene. Position your contents with CSS; a layer is an absolute full-stage motion wrapper. The engine owns the wrappers' transform, opacity and filter. Put your own transforms on an inner child. Content is clipped to the stage.

The React entry keeps its `"use client"` directive. Server rendering produces readable, static markup; DOM initialization happens in effects. Strict Mode cleanup is supported. Equivalent inline animation arrays do not recreate the engine. Changes to scene/layer/camera settings reconnect the engine at the current native scroll position; changing duration can therefore change the current timeline progress. Callback updates do not reconnect it.

React is an optional peer, supporting versions 18 and 19. The default package and browser entry never import React. The source includes a Next.js client-component example in `examples/nextjs/Story.tsx`.

## JavaScript / npm

```html
<div id="story">
  <section id="arrival">
    <img class="mountains" src="/mountains.png" alt="" />
    <h1 class="title">Discover the world</h1>
  </section>
  <section id="journey"><h2>A new adventure</h2></section>
</div>
```

```js
import { createDirector } from "scroll-director";
import "scroll-director/style.css";

const director = createDirector(document.querySelector("#story"), {
  scenes: [
    {
      id: "arrival", element: "#arrival", duration: 2000,
      camera: { zoom: [1, 1.2] },
      layers: [
        { id: "mountains", element: ".mountains", depth: 0.5 },
        { id: "title", element: ".title", animate: { y: [0, -100] } },
      ],
    },
    { id: "journey", element: "#journey", duration: 1500, transition: "dissolve" },
  ],
});

director.goTo("journey");
// director.seek(0.5); director.refresh(); director.destroy();
```

Selectors are scoped to the host for scenes and to the corresponding scene for layers. You can pass actual elements instead. The vanilla adapter creates stage, camera and layer wrappers, preserving transforms on your authored layer elements. `destroy()` restores the original DOM, inline styles, accessibility attributes and order. Keep ownership of the mounted subtree with the engine until destruction; use the React adapter for React-owned DOM.

## Plain script

Copy `dist/` to your static assets and use the same markup and scene configuration:

```html
<link rel="stylesheet" href="./scroll-director/scroll-director.css" />
<script src="./scroll-director/scroll-director.browser.js"></script>
<script>
  const director = ScrollDirector.createDirector(
    document.querySelector("#story"),
    { scenes: [{ id: "arrival", element: "#arrival", duration: 2000 }] }
  );
</script>
```

Both npm ESM and standalone IIFE builds are distributed, with TypeScript declarations. There is no classic CommonJS build. The runtime has no network requests, assets or animation-library dependencies. The example page optionally loads Google Fonts, with local font fallbacks.

## Timing model

**Duration is scroll distance in CSS pixels, not elapsed milliseconds.** Scrolling 2000 px plays a scene of `duration: 2000`. Scrolling backwards retraces it exactly. There are no wheel/touch handlers, scroll locking, snapping or continuous animation loops.

Transitions are incoming, with their **own additional** scroll budget. The outgoing scene rests at progress 1 and the incoming scene at 0 during the transition; the next scene's animation starts after it finishes.

```js
{ id: "a", duration: 2000 }
{ id: "b", duration: 1500, transition: { type: "dissolve", duration: 400 } }
// Total: 3900 px. A: 0–2000; transition: 2000–2400; B: 2400–3900.
```

A transition string uses 300 px. The first scene's transition is ignored. A `cut`, or a transition of duration 0, adds no scroll distance. `scenechange` switches at the midpoint of a transition; during a cut it switches at the boundary. Boundary frames and progress are clamped.

| Transition | Behavior |
| --- | --- |
| `cut` (default) | Instant scene switch |
| `dissolve` | Incoming and outgoing opacity crossfade |
| `fade` | Fade through the stage background |
| `zoom` | Crossfade with scale |
| `mask` | Reveal incoming scene from left to right |
| `blur` | Crossfade with up to 12 px blur; opt in for heavier effects |

## Animation and keyframes

Camera tracks: `x`, `y`, `z` (px), `zoom` (scale), `rotate`, `rotateX`, `rotateY` (degrees). Each scene uses a CSS perspective of 1200 px.

Layer `animate` tracks: `x`, `y`, `z` (px), `scale`, `scaleX`, `scaleY`, `rotate`, `rotateX`, `rotateY` (degrees), `opacity` (clamped to 0–1), and `blur` (nonnegative px). `depth` adds vertical parallax: `-depth × stageHeight × 0.25 × sceneProgress`. Camera and layer transforms compose independently.

Every track accepts a constant number, an evenly spaced numeric array, or explicit keyframes:

```js
{
  id: "title",
  start: 0.1, end: 0.8, easing: "ease-out",
  animate: {
    y: [40, 0, -40],
    opacity: { values: [0, 1, 1, 0], offsets: [0, 0.2, 0.8, 1] },
    rotate: { values: [0, 8], easing: "ease-in-out" },
  },
}
```

Layer `start`/`end` define a local scene-progress window (`0 <= start < end <= 1`). Values outside it hold the nearest endpoint. Layer easing changes the whole local clock; track easing is applied separately to each keyframe segment. Supported easings: `linear`, `ease-in`, `ease-out`, `ease-in-out`, `smoothstep`. Explicit offsets must match the value count, strictly increase, and include 0 and 1.

Text sequencing uses layers with separate progress windows. Object assembly uses independent layers with position/rotation tracks, as in the demo. Automatic text splitting, meshes or particle fragmentation are not implemented.

## Controls and events

Use the return value of `createDirector`, or a React `ref<DirectorHandle>`:

| Member | Behavior |
| --- | --- |
| `getSnapshot()` | A copy of global progress, active scene, local progress and all scene frames; `null` after destruction |
| `seek(progress, { behavior? })` | Scroll the actual document to normalized 0–1 progress |
| `goTo(id, { progress?, behavior? })` | Navigate directly to a scene's local progress (default 0) |
| `refresh()` | Remeasure stage height and host offset, then render immediately |
| `on("update", listener)` | Subscribe to rendered frames; returns an unsubscribe function |
| `on("scenechange", listener)` | Subscribe to active scene changes; returns an unsubscribe function |
| `destroy()` | Cancel the pending frame, disconnect listeners/observers and restore the DOM; repeatable |

Navigation defaults to instant. `{ behavior: "smooth" }` opts into browser-native smooth scrolling. Reduced motion forces instant navigation. The runtime never simulates wheel input. `onUpdate` and `onSceneChange` options receive the same frame shapes. React also accepts `onError`; without one, setup errors are surfaced to React error boundaries. Invalid imperative setup throws and rolls back DOM changes.

Additional director options: `height` (positive pixel number or CSS length, default `100svh`), `scroller` (an ancestor scrollable element), `reducedMotion` (`"auto"`, `"always"`, `"never"`, default `"auto"`). Nested scrollers default to their current client height when `height` is omitted. Call `refresh()` after moving the host without a size change, or after changing an ancestor's offset in a way a ResizeObserver cannot observe. Load, font readiness, resize, pageshow and container size changes schedule a refresh automatically.

## Pure timeline / future editors

```js
import { createTimeline, evaluateTimeline } from "scroll-director/timeline";

const timeline = createTimeline([
  { id: "arrival", duration: 2000, camera: { zoom: [1, 1.5] } },
  { id: "journey", duration: 1500, transition: "mask" },
]);
const frame = evaluateTimeline(timeline, 0.5);
```

This entry imports no DOM or React code and runs in Node. Scene definitions are JSON-compatible. Compilation copies/freezes the definitions so later caller mutations cannot affect the runtime. This provides a foundation for a future editor; **ScrollDirector Studio is not implemented**.

## Accessibility and performance

- Native document scrolling and keyboard behavior are preserved. Inactive scenes are hidden and inert; fully transparent animated layers are inert too. Navigation never forcibly moves focus. Add an explicit focus policy for your application's chapter controls when appropriate.
- With `prefers-reduced-motion: reduce`, every scene enters normal document flow, remains accessible, and has motion, opacity hiding and pinning disabled. `seek`/`goTo` navigate to the corresponding static scene, not an animated subframe. Setting `reducedMotion: "never"` explicitly overrides this behavior.
- Scroll events schedule at most one requestAnimationFrame. The runtime stops when idle or the document is hidden. Scroll frames read the cached host offset rather than measuring layout in the cinematic mode. Visible layer wrappers receive temporary `will-change`; there are no permanently running tweens or timers.
- The engine evaluates all configured scenes/layers per update. Large DOM trees, many promoted layers and large blur surfaces can still be expensive. This is not a performance guarantee for arbitrary content.
- Sticky positioning needs an ancestor chain compatible with sticky layouts. Avoid unrelated overflow clipping, transformed scroll containers and nested directors. This first release supports one native vertical window/element scroller per director; arbitrary external smooth-scroll drivers are not integrated.

## Verification and scope

```sh
npm run typecheck
npm test
npm run build
npm run test:browser
# Optional, when the matching Playwright browser is already installed:
BROWSER=firefox npm run test:browser
BROWSER=webkit npm run test:browser
```

Browser checks intercept a synthetic HTTPS origin. They start **no HTTP/application server**. Checks cover deterministic forward/reverse/jump styles, camera/parallax, navigation, reload at depth, resizing, layout changes, reduced motion, nested scrollers, DOM restoration, React Strict Mode, dynamic settings and the actual demo controls. Screenshots are written to `artifacts/`. These are automated desktop/browser checks, not physical-device verification.

No WebGL renderer, visual editor, automatic text splitting, audio/video synchronization, horizontal scroll driver, arbitrary CSS unit interpolation or plugin API is included. The first version focuses on deterministic DOM scenes. Build artifacts and test screenshots are generated; only library output, declarations, styles and notices are packed for consumers.

## License

MIT. The SVG demo assets are authored for this project.
