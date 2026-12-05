export const snippets = {
  react: {
    note: "Import components from /react and include the stylesheet once. Scene duration is scroll distance in pixels.",
    code: `import { Director, Scene, Camera, Layer } from "scroll-director/react";
import "scroll-director/style.css";

export default function Story() {
  return <Director>
    <Scene id="intro" duration={1600}>
      <Camera zoom={[1, 1.2]} />
      <Layer animate={{ y: [40, -40], opacity: [1, 0] }}>
        <h1>Let the story unfold.</h1>
      </Layer>
    </Scene>
    <Scene id="chapter-two" duration={1200} transition="dissolve">
      <Layer><h2>A new perspective.</h2></Layer>
    </Scene>
  </Director>;
}`,
  },
  javascript: {
    note: "Create #story with #intro, .title and #chapter-two elements before mounting. Destroy the handle when removing the story.",
    code: `import { createDirector } from "scroll-director";
import "scroll-director/style.css";

const director = createDirector(document.querySelector("#story"), {
  scenes: [
    {
      id: "intro", element: "#intro", duration: 1600,
      camera: { zoom: [1, 1.2] },
      layers: [
        { id: "title", element: ".title",
          animate: { y: [40, -40], opacity: [1, 0] } }
      ]
    },
    { id: "chapter-two", element: "#chapter-two",
      duration: 1200, transition: "dissolve" }
  ]
});

// director.seek(0.5);
// director.destroy();`,
  },
  nextjs: {
    note: 'Save as a Client Component, for example app/Story.tsx. Callback and ref use belongs inside this "use client" boundary.',
    code: `"use client";

import { useRef } from "react";
import { Director, Scene, Layer } from "scroll-director/react";
import type { DirectorHandle } from "scroll-director/react";
import "scroll-director/style.css";

export default function Story() {
  const director = useRef<DirectorHandle>(null);
  return <>
    <button onClick={() => director.current?.seek(0)}>Reset</button>
    <Director ref={director}>
      <Scene id="intro" duration={1600}>
        <Layer animate={{ y: [40, -40] }}>
          <h1>Let the story unfold.</h1>
        </Layer>
      </Scene>
    </Director>
  </>;
}`,
  },
  html: {
    note: "Download and extract the browser archive first. It contains the lib directory, a complete example and local landscape assets.",
    code: `<link rel="stylesheet" href="./lib/scroll-director.css" />
<div id="story">
  <section id="intro"><h1 class="title">Let the story unfold.</h1></section>
  <section id="chapter-two"><h2>A new perspective.</h2></section>
</div>
<script src="./lib/scroll-director.browser.js"></script>
<script>
  const director = ScrollDirector.createDirector(
    document.querySelector("#story"), {
      scenes: [
        { id: "intro", element: "#intro", duration: 1600,
          layers: [{ id: "title", element: ".title",
            animate: { y: [40, -40] } }] },
        { id: "chapter-two", element: "#chapter-two",
          duration: 1200, transition: "dissolve" }
      ]
    }
  );
</script>`,
  },
};

export const exampleContent = {
  parallax: {
    title: "Parallax layers",
    description: "A small depth value keeps the background nearly still. Larger values bring the foreground through the frame faster.",
    help: "Drag the timeline to compare how the background, mountains and foreground move at different depths.",
    code: `{
  id: "landscape", duration: 1200,
  element: '[data-scene="landscape"]',
  layers: [
    { id: "far", element: ".far", depth: 0.1 },
    { id: "mid", element: ".mid", depth: 0.4 },
    { id: "near", element: ".near", depth: 0.9 }
  ]
}`,
  },
  camera: {
    title: "Camera movement",
    description: "A camera moves the whole scene. Its layers keep their own positions and motion inside the transformed world.",
    help: "Move through the first scene to see the camera zoom, translate and gently rotate the landscape.",
    code: `{
  id: "landscape", duration: 1200,
  element: '[data-scene="landscape"]',
  camera: {
    zoom: [1, 1.35],
    x: [0, -25],
    rotate: [0, 4]
  }
}`,
  },
  transitions: {
    title: "Scene transitions",
    description: "A transition belongs to the incoming scene and has its own scroll budget. The scene’s local animation begins after it completes.",
    help: "Choose a transition, then drag through the midpoint of the timeline to see it between the two scenes.",
    code: `{
  id: "assembly", duration: 1000,
  element: '[data-scene="assembly"]',
  transition: {
    type: "dissolve",
    duration: 300
  }
}`,
  },
  text: {
    title: "Text sequencing",
    description: "Give each line its own progress window. Numeric keyframes fade a line in, hold it, then fade it out as the next arrives.",
    help: "Scrub the first scene to reveal three lines in order. In reduced-motion mode they remain visible in reading order.",
    code: `{
  id: "line-one", element: '[data-line="one"]',
  start: 0, end: 0.4,
  animate: {
    y: [25, 0, -25],
    opacity: [0, 1, 0]
  }
}
// Line two: start 0.3, end 0.7
// Line three: start 0.6, end 1`,
  },
};
