# Architecture and first-release contract

The package has three layers:

1. `src/core/`: JSON-compatible definitions, validation, keyframe interpolation, immutable timeline compilation and pure frame evaluation. No DOM, React or ambient scroll state.
2. `src/dom/`: native scroll input, cached layout measurements, sticky stage, CSS camera/layer rendering, media preference and lifecycle cleanup. At most one scheduled frame; no permanent loop. The vanilla mount generates wrappers; prepared React markup is bound in place.
3. `src/react/`: declarative components register scene/camera/layer definitions. Effects connect the same DOM engine without moving React-owned nodes. Equivalent serialized settings and element references avoid unnecessary reconnections. Source-setting changes reconnect; callback changes do not.

`scripts/build.mjs` emits npm ESM, declarations, a pure timeline entry, a React client entry, CSS and a standalone `ScrollDirector` IIFE. React is external and optional. There are no runtime dependencies. There is no CommonJS build.

## Time

`duration` is CSS scroll pixels. Scene content and incoming transitions use distinct budgets. The sum of both is the scroll range. The host reserves that range plus enough stage/viewport height to reach the final frame even when it is the last item on the page.

For a frame, position is `clamp((scrollTop - hostStart) / totalDistance) × totalDistance`. A scene's local progress is clamped relative to its content start and duration. Its clock remains at 0 before its content starts and 1 after its content ends. Transitions only compose adjacent scene shells; they do not change either scene's content clock. Active scene changes at the transition midpoint. Exact end positions select the following scene, except the final endpoint which remains on the last scene.

No accumulated wheel deltas, stored playhead, spring smoothing, user-agent scroll interception, asynchronous tween completion or direction-based side effects participate in frame calculation. `seek` and `goTo` update the real native scroll position. Browser restoration and bfcache are remeasured on `pageshow`.

## DOM ownership

Vanilla scenes are temporarily moved into a generated stage with comment placeholders preserving their original locations. A world wrapper carries the camera. Motion wrappers surround layer elements so existing authored transforms remain on the inner elements. Prepared `data-sd-stage`, `data-sd-world` and `data-sd-layer` wrappers are reused by the React adapter. The director restores remembered styles/classes/attributes and removes generated wrappers on destruction, in reverse order. Failed setup rolls back.

The core validates ids, numeric values, track offsets, progress windows and transition names before DOM changes. DOM resolution also completes before mutation. A host cannot have two mounted engines. Scenes cannot be nested. Layer selectors resolve inside their own scene. Users should not move a vanilla-owned subtree until it is destroyed.

## Access and rendering costs

Inactive scenes are `visibility: hidden`, `aria-hidden` and inert; opacity alone is not the access policy. Fully transparent layers are inert. In reduced-motion mode, the stage is unpinned, scenes return to normal document flow, all content is exposed and motion styles are neutralized. Media changes apply at runtime. The adapter does not assign keyboard focus or override native keys.

Scroll reads/writes are coalesced into one frame. Stage/host measurements happen during refresh; cinematic updates read only the scroll position. Reduced-motion updates measure static scene positions to report the current chapter. ResizeObserver, window/visual viewport resize, load, fonts and pageshow request refreshes. Hidden documents cancel pending frames; a later visibility change refreshes the current position. All scenes/layers are evaluated; visibility prevents paint of inactive scenes, but the algorithm remains linear in the configured layer count. Blur transitions and complex content need application-level profiling.

## Verification

Unit tests establish deterministic frame evaluation, reverse/jump equivalence, transition endpoints, keyframe interpolation, validation and definition isolation. Browser tests load real builds through Playwright request interception, without starting any server. They cover native coordinates, style reversibility, navigation, restoration, resize/layout changes, reduced motion, DOM cleanup, nested scrollers, SSR/Strict Mode and dynamic React settings. Screenshot files are local generated artifacts. Physical device performance and arbitrary consumer layouts are outside this test claim.

## Studio boundary

Scene definitions can be serialized to JSON today. There is no visual editor, importable project file schema/version migration, editor selection model, asset store, undo/redo system, plugin protocol, generated code exporter or hosted service. Those require separate product design and implementation. Do not present the runtime preview as a released Studio product.
