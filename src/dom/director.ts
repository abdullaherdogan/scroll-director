import { clamp, createTimeline, evaluateTimeline, finite, layerProgress, sample } from "../core/timeline.js";
import type { CameraOptions, DirectorControls, DirectorEvents, DirectorOptions, LayerDefinition, NavigationOptions, TimelineFrame } from "../core/types.js";

const owners = new WeakSet<HTMLElement>();
const copy = (frame: TimelineFrame): TimelineFrame => ({ ...frame, scenes: frame.scenes.map(scene => ({ ...scene })) });
const set = (element: HTMLElement, property: string, value: string) => {
  if (element.style.getPropertyValue(property) !== value) element.style.setProperty(property, value);
};
function resolve(root: HTMLElement, target: HTMLElement | string): HTMLElement {
  const element = typeof target === "string" ? root.querySelector<HTMLElement>(target) : target;
  if (!element || !root.contains(element) || element === root || element.namespaceURI !== "http://www.w3.org/1999/xhtml") throw new TypeError(`Missing descendant HTML element: ${String(target)}`);
  return element;
}
function cameraTransform(camera: CameraOptions = {}, p: number): string {
  return `translate3d(${sample(camera.x, p)}px, ${sample(camera.y, p)}px, ${sample(camera.z, p)}px) rotateX(${sample(camera.rotateX, p)}deg) rotateY(${sample(camera.rotateY, p)}deg) rotate(${sample(camera.rotate, p)}deg) scale(${sample(camera.zoom, p, 1)})`;
}
function layerTransform(layer: LayerDefinition, p: number, height: number): string {
  const local = layerProgress(layer, p), m = layer.animate ?? {};
  const scale = sample(m.scale, local, 1);
  const y = sample(m.y, local) - (layer.depth ?? 0) * height * .25 * p;
  return `translate3d(${sample(m.x, local)}px, ${y}px, ${sample(m.z, local)}px) rotateX(${sample(m.rotateX, local)}deg) rotateY(${sample(m.rotateY, local)}deg) rotate(${sample(m.rotate, local)}deg) scale(${scale * sample(m.scaleX, local, 1)}, ${scale * sample(m.scaleY, local, 1)})`;
}

/** Mounts on existing content. All generated DOM, styles, listeners and observers are restored on destroy. */
export function createDirector(host: HTMLElement, options: DirectorOptions): DirectorControls {
  if (!host?.ownerDocument?.defaultView || !host.isConnected) throw new TypeError("ScrollDirector needs a connected browser HTMLElement.");
  if (owners.has(host)) throw new Error("This element already has a ScrollDirector. Destroy it first.");
  const timeline = createTimeline(options.scenes);
  if (typeof options.height === "number" && (!Number.isFinite(options.height) || options.height <= 0)) throw new RangeError("height must be positive and finite.");
  if (typeof options.height === "string" && (!host.ownerDocument.defaultView.CSS.supports("height", options.height) || ["auto", "inherit", "initial", "unset"].includes(options.height))) throw new TypeError("height must be a CSS length such as 100svh or 600px.");
  if (options.reducedMotion && !["auto", "always", "never"].includes(options.reducedMotion)) throw new TypeError("Unknown reducedMotion policy.");
  const doc = host.ownerDocument, win = doc.defaultView!;
  const scroller = options.scroller;
  if (scroller && (!scroller.contains(host) || scroller === host)) throw new TypeError("scroller must be an ancestor of the director.");
  // Resolve everything before changing the document: invalid input is transactional.
  const targets = options.scenes.map(scene => ({
    element: resolve(host, scene.element),
    layers: (scene.layers ?? []).map(layer => ({ definition: layer, element: resolve(resolve(host, scene.element), layer.element) })),
  }));
  const all = new Set<HTMLElement>();
  for (const target of targets) {
    if (all.has(target.element) || targets.some(other => other !== target && target.element.contains(other.element))) throw new TypeError("Scene elements must be distinct and cannot be nested.");
    all.add(target.element);
    for (const layer of target.layers) {
      if (all.has(layer.element)) throw new TypeError("Each layer needs its own element.");
      all.add(layer.element);
    }
  }
  const undo: Array<() => void> = [];
  const saved = new Set<HTMLElement>();
  const originalStyles = new Map<HTMLElement, string | null>();
  const remember = (element: HTMLElement, className?: string) => {
    if (!saved.has(element)) {
      saved.add(element);
      originalStyles.set(element, element.getAttribute("style"));
      const attrs = ["aria-hidden", "inert", "data-sd-reduced"].map(name => [name, element.getAttribute(name)] as const);
      undo.push(() => attrs.forEach(([name, value]) => value === null ? element.removeAttribute(name) : element.setAttribute(name, value)));
    }
    if (className && !element.classList.contains(className)) {
      const hadClass = element.hasAttribute("class");
      element.classList.add(className);
      undo.push(() => { element.classList.remove(className); if (!hadClass && !element.classList.length) element.removeAttribute("class"); });
    }
  };
  const lifetime = new AbortController();
  let observer: ResizeObserver | undefined;
  let frameId = 0, measure = false, destroyed = false, reduced = false;
  let start = 0, stageHeight = 1, snapshot = evaluateTimeline(timeline, 0), previousId: string | undefined;
  const listeners = new Map<keyof DirectorEvents, Set<(frame: TimelineFrame) => void>>();
  const media = win.matchMedia("(prefers-reduced-motion: reduce)");
  const scrollPosition = () => scroller ? scroller.scrollTop : win.scrollY;
  const documentTop = (element: HTMLElement) => element.getBoundingClientRect().top + scrollPosition() - (scroller ? scroller.getBoundingClientRect().top + scroller.clientTop : 0);
  let stage: HTMLElement;
  let bindings: Array<{ element: HTMLElement; world: HTMLElement; layers: Array<{ definition: LayerDefinition; element: HTMLElement }> }>;
  const emit = (event: keyof DirectorEvents) => {
    for (const listener of listeners.get(event) ?? []) listener(copy(snapshot));
    if (event === "update") options.onUpdate?.(copy(snapshot));
    else options.onSceneChange?.(copy(snapshot));
  };
  const apply = () => {
    if (destroyed) return;
    if (reduced) {
      // In static mode every scene remains in document flow and accessible.
      const y = scrollPosition();
      let index = 0;
      for (let i = 0; i < bindings.length; i++) if (documentTop(bindings[i]!.element) <= y + 1) index = i;
      snapshot = evaluateTimeline(timeline, timeline.scenes[index]!.start / timeline.duration);
    } else snapshot = evaluateTimeline(timeline, (scrollPosition() - start) / timeline.duration);
    for (const [index, binding] of bindings.entries()) {
      const state = snapshot.scenes[index]!;
      const visible = reduced || state.visible;
      const active = reduced || snapshot.sceneIndex === index;
      set(binding.element, "visibility", visible ? "visible" : "hidden");
      set(binding.element, "opacity", reduced ? "1" : String(state.opacity));
      set(binding.element, "transform", reduced ? "none" : `scale(${state.scale})`);
      set(binding.element, "filter", !reduced && state.blur ? `blur(${state.blur}px)` : "none");
      set(binding.element, "clip-path", !reduced && state.clip ? `inset(0 ${state.clip}% 0 0)` : "none");
      set(binding.element, "pointer-events", active ? "auto" : "none");
      binding.element.inert = !active;
      binding.element.setAttribute("aria-hidden", String(!active));
      set(binding.world, "transform", reduced ? "none" : cameraTransform(timeline.scenes[index]!.camera, state.progress));
      for (const layer of binding.layers) {
        const p = layerProgress(layer.definition, state.progress), motion = layer.definition.animate ?? {};
        set(layer.element, "transform", reduced ? "none" : layerTransform(layer.definition, state.progress, stageHeight));
        const opacity = reduced ? 1 : clamp(sample(motion.opacity, p, 1));
        set(layer.element, "opacity", String(opacity));
        layer.element.inert = !reduced && opacity <= .001;
        const blur = reduced ? 0 : Math.max(0, sample(motion.blur, p));
        set(layer.element, "filter", blur ? `blur(${blur}px)` : "none");
        set(layer.element, "will-change", !reduced && visible ? "transform, opacity" : "auto");
      }
    }
    const changed = snapshot.sceneId !== previousId;
    previousId = snapshot.sceneId;
    emit("update");
    if (changed && !destroyed) emit("scenechange");
  };
  const refresh = () => {
    if (destroyed) return;
    reduced = options.reducedMotion === "always" || (options.reducedMotion !== "never" && media.matches);
    host.dataset.sdReduced = String(reduced);
    if (reduced) set(host, "height", "auto");
    else {
      stageHeight = stage.getBoundingClientRect().height;
      const viewport = scroller ? scroller.clientHeight : win.innerHeight;
      set(host, "height", `${timeline.duration + Math.max(1, stageHeight, viewport)}px`);
    }
    start = documentTop(host);
    apply();
  };
  const schedule = (needsMeasure = false) => {
    if (destroyed) return;
    measure ||= needsMeasure;
    if (frameId || doc.hidden) return;
    frameId = win.requestAnimationFrame(() => {
      frameId = 0;
      if (measure) { measure = false; refresh(); } else apply();
    });
  };
  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    lifetime.abort();
    observer?.disconnect();
    win.cancelAnimationFrame(frameId);
    frameId = 0;
    listeners.clear();
    for (const restore of undo.reverse()) restore();
    // Restore attributes after reparenting, without touching the live CSSStyleDeclaration.
    for (const [element, style] of originalStyles) {
      if (style === null) element.removeAttribute("style");
      else element.setAttribute("style", style);
    }
    owners.delete(host);
  };
  const scrollTo = (top: number, navigation: NavigationOptions = {}) => {
    const target = scroller ?? win;
    target.scrollTo({ top, behavior: !reduced && navigation.behavior === "smooth" ? "smooth" : "instant" });
    schedule();
  };
  const controls: DirectorControls = {
    getSnapshot: () => destroyed ? null : copy(snapshot),
    refresh,
    seek(progress, navigation) {
      if (destroyed) return;
      finite(progress, "progress");
      if (reduced) {
        const state = evaluateTimeline(timeline, progress);
        scrollTo(documentTop(bindings[state.sceneIndex]!.element), navigation);
      } else scrollTo(start + clamp(progress) * timeline.duration, navigation);
    },
    goTo(id, navigation = {}) {
      if (destroyed) return;
      const index = timeline.scenes.findIndex(scene => scene.id === id);
      if (index < 0) throw new RangeError(`Unknown scene: ${id}`);
      const p = navigation.progress ?? 0;
      finite(p, "scene progress");
      const scene = timeline.scenes[index]!;
      if (reduced) scrollTo(documentTop(bindings[index]!.element), navigation);
      else scrollTo(start + scene.start + scene.duration * clamp(p), navigation);
    },
    destroy,
    on(event, listener) {
      if (destroyed) return () => {};
      let group = listeners.get(event);
      if (!group) { group = new Set(); listeners.set(event, group); }
      group.add(listener);
      return () => group.delete(listener);
    },
  };
  try {
    owners.add(host);
    remember(host, "sd-director");
    // Snapshot authored nodes before moving them into the stage.
    for (const target of targets) {
      remember(target.element);
      for (const layer of target.layers) remember(layer.element);
      const existingWorld = [...target.element.children].find(child => child.hasAttribute("data-sd-world")) as HTMLElement | undefined;
      if (existingWorld) remember(existingWorld);
    }
    stage = [...host.children].find(child => child.hasAttribute("data-sd-stage")) as HTMLElement;
    if (!stage) {
      stage = doc.createElement("div");
      stage.dataset.sdStage = "";
      host.append(stage);
      undo.push(() => stage.remove());
      for (const target of targets) {
        const placeholder = doc.createComment("scroll-director scene");
        target.element.before(placeholder);
        stage.append(target.element);
        undo.push(() => placeholder.replaceWith(target.element));
      }
    } else if (targets.some(target => target.element.parentElement !== stage)) throw new TypeError("Prepared scene elements must be direct children of data-sd-stage.");
    remember(stage, "sd-stage");
    const height = options.height ?? (scroller ? `${scroller.clientHeight}px` : "100svh");
    set(host, "--sd-height", typeof height === "number" ? `${height}px` : height);
    bindings = targets.map((target, index) => {
      remember(target.element, "sd-scene");
      let world = [...target.element.children].find(child => child.hasAttribute("data-sd-world")) as HTMLElement;
      if (!world) {
        world = doc.createElement("div"); world.dataset.sdWorld = "";
        world.append(...target.element.childNodes);
        target.element.append(world);
        undo.push(() => world.replaceWith(...world.childNodes));
      }
      remember(world, "sd-world");
      const layers = target.layers.map(layer => {
        let element = layer.element;
        if (!world.contains(element)) throw new TypeError("Layers must be inside their scene's world.");
        if (!element.hasAttribute("data-sd-layer")) {
          const wrapper = doc.createElement("div");
          element.before(wrapper); wrapper.append(element);
          undo.push(() => wrapper.replaceWith(...wrapper.childNodes));
          element = wrapper;
        }
        remember(element, "sd-layer");
        return { definition: timeline.scenes[index]!.layers!.find(item => item.id === layer.definition.id)!, element };
      });
      return { element: target.element, world, layers };
    });
    const events = { signal: lifetime.signal, passive: true };
    (scroller ?? win).addEventListener("scroll", () => schedule(), events);
    win.addEventListener("resize", () => schedule(true), events);
    win.visualViewport?.addEventListener("resize", () => schedule(true), events);
    win.addEventListener("pageshow", () => schedule(true), events);
    win.addEventListener("load", () => schedule(true), events);
    media.addEventListener("change", () => schedule(true), events);
    doc.addEventListener("visibilitychange", () => {
      if (doc.hidden) { win.cancelAnimationFrame(frameId); frameId = 0; }
      else schedule(true);
    }, events);
    observer = new win.ResizeObserver(() => schedule(true));
    for (const element of new Set([host, stage, scroller ?? doc.body])) observer.observe(element);
    void doc.fonts?.ready.then(() => schedule(true));
    refresh();
    return controls;
  } catch (error) { destroy(); throw error; }
}
