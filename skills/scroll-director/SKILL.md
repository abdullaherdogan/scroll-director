---
name: scroll-director
description: Build or debug scenes, camera moves, layered parallax, and scroll-driven transitions in projects using ScrollDirector (scroll-director). Use for React, Next.js, vanilla JavaScript, and the standalone browser bundle.
---

# ScrollDirector

Check the package version in the consuming app. This guide covers v0.1.x. Use the installed declarations to confirm exports and rely on a local archive or existing installation when the project uses a development build. For additional options, see the [package README](../../README.md).

## Choose the entry point

| App | Entry point |
| --- | --- |
| React or Next.js | `Director`, `Scene`, `Layer`, `Camera` from `scroll-director/react`. Put the story component behind a client boundary in Next.js. |
| Bundled JavaScript | `createDirector` from `scroll-director`. Mount after the host and its scene elements are connected. |
| Plain HTML | Include `scroll-director.css` and `scroll-director.browser.js`, then call `ScrollDirector.createDirector` with the same arguments as the JavaScript entry. |
| Evaluate a timeline without the DOM | `createTimeline` and `evaluateTimeline` from `scroll-director/timeline`. |

Import `scroll-director/style.css` once in a bundled app. It provides the sticky stage, scene wrappers, and reduced-motion layout.

## Build a story

1. Give each scene a unique ID and a positive `duration` in **CSS pixels of scrolling**. Set the transition on the incoming scene. A named transition such as `"mask"` adds 300 px, and `{ type: "mask", duration: 240 }` adds 240 px. A cut adds zero pixels. The outgoing scene holds its last frame during the transition, and the incoming scene begins its own timeline afterward.
2. Use the camera for motion shared by all layers. Use layer `depth` for vertical parallax that scales with stage height. Use `animate.x` and `animate.y` for explicit routes. Positive X moves right, and positive Y moves down. Positive depth adds upward movement.
3. Use arrays for evenly spaced numeric keyframes. Layer `start` and `end` are fractions of the scene, with `0 <= start < end <= 1`. Use `{ values, offsets, easing }` for uneven spacing. Offsets start at 0, end at 1, and strictly increase. Scale and zoom are ratios, rotation is in degrees, and translations are in pixels.
4. Style content inside the layer. The layer itself fills the stage by default and owns its animation transform. Put authored transforms on a child. Compose the first frame and the static layout before adding motion.

### React and Next.js

```tsx
"use client";

import { Camera, Director, Layer, Scene } from "scroll-director/react";
import "scroll-director/style.css";

export function Story() {
  return (
    <Director>
      <Scene id="opening" duration={900}>
        <Camera zoom={[1, 1.08]} />
        <Layer style={{ display: "grid", placeItems: "center" }}
          start={0.1} end={0.85} animate={{ x: [-36, 0], opacity: [0.7, 1] }}>
          <h2>Opening scene</h2>
        </Layer>
      </Scene>
      <Scene id="details" duration={650} transition="dissolve">
        <h2>Details</h2>
      </Scene>
    </Director>
  );
}
```

Place scenes directly under `Director` so they render as direct children of the stage. Each scene can contain one camera. Use a React ref typed as `DirectorHandle` for navigation. Keep React in control of the markup by using these components when the app owns the scene DOM.

### Vanilla JavaScript and HTML

Create a host such as `<div id="story"><section id="intro"><h2 class="title">Intro</h2></section></div>`. Include the stylesheet and mount this configuration with the imported `createDirector` or the standalone global:

```js
const host = document.querySelector("#story");
if (host) {
  const director = createDirector(host, {
    scenes: [{
      id: "intro",
      element: "#intro",
      duration: 900,
      layers: [{ id: "title", element: ".title", animate: { y: [24, 0] } }],
    }],
  });
  // Call director.destroy() when your app removes this story.
}
```

Scene selectors resolve inside the host, and layer selectors resolve inside their scene. Vanilla setup may wrap and move the authored elements. Mount once per host and clean up before remounting.

## Diagnose the common failures

- **Stage scrolls away.** Confirm that CSS is loaded. Inspect ancestor overflow and confirm the sticky stage belongs to the same native scroller the director reads. Pass the actual ancestor element as `scroller` for a nested scroll region.
- **Animation moves too fast or never reaches the last pose.** Count scene durations plus incoming transitions as scroll distances. Check that the scroll region can reach its end and inspect `getSnapshot()` to compare global `progress` with `sceneProgress`.
- **A jump lands in the wrong place.** Use `goTo(sceneId, { progress })` to jump within a scene or `seek(progress)` for the whole story. Call `refresh()` after layout moves the host without a size change.
- **Layer is clipped or text disappears.** Check the stage bounds and the size and position of inner elements. An animated scene is clipped to the stage. Inactive scenes and fully transparent layers become inert, so keep essential navigation outside them.

Check a midpoint by scrolling forward and then reversing to the same position. Verify mobile framing and reduced motion, where the engine exposes the scenes in normal document flow.
