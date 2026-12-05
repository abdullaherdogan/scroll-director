"use client";

import { useRef } from "react";
import { Camera, Director, Layer, Scene } from "scroll-director/react";
import type { DirectorHandle } from "scroll-director/react";
import "scroll-director/style.css";

/** Copy into a React application with the locally packed package installed. No external assets required. */
export default function Story() {
  const director = useRef<DirectorHandle>(null);
  return <>
    <nav aria-label="Story chapters" style={{ position: "fixed", top: 16, right: 16, zIndex: 20, display: "flex", gap: 8 }}>
      <button onClick={() => director.current?.goTo("arrival", { progress: .25 })}>Arrival</button>
      <button onClick={() => director.current?.goTo("journey", { progress: .5 })}>Journey</button>
      <button onClick={() => director.current?.seek(0)}>Reset</button>
    </nav>
    <Director ref={director}>
      <Scene id="arrival" duration={2000} style={{ background: "#cad2bc", color: "#233c2e" }}>
        <Camera zoom={[1, 1.2]} rotate={[0, 3]} />
        <Layer depth={.4}>
          <div aria-hidden="true" style={{ position: "absolute", inset: "40% -20% -30%", background: "#83977c", clipPath: "polygon(0 100%,25% 20%,40% 65%,70% 0,100% 100%)" }} />
        </Layer>
        <Layer animate={{ y: [30, -50], opacity: [1, 1, 0] }}>
          <div style={{ position: "absolute", left: "8%", top: "20%" }}><h1 style={{ font: "clamp(36px,7vw,90px) Arial" }}>A different perspective.</h1><p>A native scroll story, directed by you.</p></div>
        </Layer>
      </Scene>
      <Scene id="journey" duration={1500} transition={{ type: "mask", duration: 400 }} style={{ background: "#233c2e", color: "#eef0e3" }}>
        <Camera zoom={[1.08, 1]} />
        <Layer start={0} end={.6} easing="ease-out" animate={{ opacity: [0, 1], y: [60, 0] }}>
          <div style={{ position: "absolute", left: "8%", top: "25%" }}><h2 style={{ font: "clamp(36px,7vw,90px) Arial" }}>A new adventure.</h2><p>Scroll backwards to retrace the same frames.</p></div>
        </Layer>
      </Scene>
    </Director>
  </>;
}
