import type { CameraOptions, CompiledScene, Easing, Keyframes, LayerDefinition, Motion, SceneDefinition, Timeline, TimelineFrame, Track, TransitionName } from "./types.js";
export type { SceneDefinition, Timeline, TimelineFrame, Track, Keyframes, Easing } from "./types.js";

export function clamp(value: number, min = 0, max = 1): number { return Math.max(min, Math.min(max, value)); }
export function finite(value: number, name: string): void {
  if (!Number.isFinite(value)) throw new RangeError(`${name} must be finite.`);
}
const easings: readonly Easing[] = ["linear", "ease-in", "ease-out", "ease-in-out", "smoothstep"];
export function ease(progress: number, easing: Easing = "linear"): number {
  const p = clamp(progress);
  switch (easing) {
    case "ease-in": return p * p * p;
    case "ease-out": return 1 - (1 - p) ** 3;
    case "ease-in-out": return p < .5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
    case "smoothstep": return p * p * (3 - 2 * p);
    default: return p;
  }
}
function keyframes(track: Exclude<Track, number>): Keyframes {
  return Array.isArray(track) ? { values: track } : track as Keyframes;
}
export function sample(track: Track | undefined, progress: number, fallback = 0): number {
  if (track === undefined) return fallback;
  if (typeof track === "number") return track;
  const { values, offsets, easing } = keyframes(track);
  const p = clamp(progress);
  if (values.length === 1) return values[0]!;
  let index = 0;
  const at = (i: number) => offsets?.[i] ?? i / (values.length - 1);
  while (index < values.length - 2 && p >= at(index + 1)) index++;
  const local = ease(clamp((p - at(index)) / (at(index + 1) - at(index))), easing);
  return values[index]! + (values[index + 1]! - values[index]!) * local;
}
function validateEasing(value: Easing | undefined): void {
  if (value !== undefined && !easings.includes(value)) throw new TypeError(`Unknown easing: ${value}`);
}
function validateTrack(track: Track, name: string): void {
  if (typeof track === "number") { finite(track, name); return; }
  const { values, offsets, easing } = keyframes(track);
  if (!Array.isArray(values) || values.length < 1) throw new TypeError(`${name} needs at least one numeric keyframe.`);
  values.forEach(value => finite(value, name));
  validateEasing(easing);
  if (offsets) {
    if (offsets.length !== values.length || values.length < 2 || offsets[0] !== 0 || offsets.at(-1) !== 1) throw new RangeError(`${name} offsets must match values and include 0 and 1.`);
    offsets.forEach((offset, i) => {
      finite(offset, name);
      if (offset < 0 || offset > 1 || (i > 0 && offset <= offsets[i - 1]!)) throw new RangeError(`${name} offsets must strictly increase from 0 to 1.`);
    });
  }
}
const motionKeys = ["x", "y", "z", "scale", "scaleX", "scaleY", "rotate", "rotateX", "rotateY", "opacity", "blur"];
const cameraKeys = ["x", "y", "z", "zoom", "rotate", "rotateX", "rotateY"];
function validateMotion(motion: Motion | CameraOptions | undefined, keys: string[]): void {
  for (const [key, value] of Object.entries(motion ?? {})) {
    if (!keys.includes(key)) throw new TypeError(`Unsupported animation property: ${key}`);
    if (value !== undefined) validateTrack(value, key);
  }
}
function cloneTrack(track: Track): Track {
  if (typeof track === "number") return track;
  const k = keyframes(track);
  return Object.freeze({ values: Object.freeze([...k.values]), ...(k.offsets ? { offsets: Object.freeze([...k.offsets]) } : {}), easing: k.easing });
}
function cloneMotion<T extends Motion | CameraOptions>(motion: T | undefined): T | undefined {
  return motion ? Object.freeze(Object.fromEntries(Object.entries(motion).filter(([, v]) => v !== undefined).map(([k, v]) => [k, cloneTrack(v)]))) as unknown as T : undefined;
}
function cloneLayer(layer: LayerDefinition): LayerDefinition {
  return Object.freeze({ id: layer.id, depth: layer.depth, animate: cloneMotion(layer.animate), start: layer.start, end: layer.end, easing: layer.easing });
}
const transitions: readonly TransitionName[] = ["cut", "fade", "dissolve", "zoom", "mask", "blur"];

/** Pure, serializable scene model. Transitions have their own scroll budget. */
export function createTimeline(definitions: readonly SceneDefinition[]): Timeline {
  if (!definitions.length) throw new RangeError("A director needs at least one scene.");
  const ids = new Set<string>();
  let cursor = 0;
  const scenes: CompiledScene[] = definitions.map((scene, index) => {
    if (!scene.id || ids.has(scene.id)) throw new TypeError(`Scene ids must be non-empty and unique: ${scene.id}`);
    ids.add(scene.id);
    finite(scene.duration, "duration");
    if (scene.duration <= 0) throw new RangeError("Scene duration must be positive scroll pixels.");
    validateMotion(scene.camera, cameraKeys);
    const layerIds = new Set<string>();
    for (const layer of scene.layers ?? []) {
      if (!layer.id || layerIds.has(layer.id)) throw new TypeError(`Layer ids must be unique inside ${scene.id}.`);
      layerIds.add(layer.id);
      if (layer.depth !== undefined) finite(layer.depth, "depth");
      const start = layer.start ?? 0, end = layer.end ?? 1;
      finite(start, "start"); finite(end, "end");
      if (start < 0 || end > 1 || start >= end) throw new RangeError("Layer start/end must satisfy 0 <= start < end <= 1.");
      validateEasing(layer.easing);
      validateMotion(layer.animate, motionKeys);
    }
    const transition = typeof scene.transition === "string" ? { type: scene.transition } : scene.transition;
    const type = transition?.type ?? "cut";
    if (!transitions.includes(type)) throw new TypeError(`Unknown transition: ${type}`);
    const requestedDuration = transition?.duration ?? 300;
    finite(requestedDuration, "transition duration");
    if (requestedDuration < 0) throw new RangeError("Transition duration cannot be negative.");
    const transitionDuration = index === 0 || type === "cut" ? 0 : requestedDuration;
    const transitionStart = cursor;
    const start = cursor + transitionDuration;
    cursor = start + scene.duration;
    finite(cursor, "total timeline duration");
    return Object.freeze({
      id: scene.id, duration: scene.duration, camera: cloneMotion(scene.camera),
      transition: Object.freeze({ type, duration: transitionDuration }),
      layers: Object.freeze((scene.layers ?? []).map(cloneLayer)),
      start, end: cursor, transitionStart, transitionType: type, transitionDuration,
    });
  });
  return Object.freeze({ scenes: Object.freeze(scenes), duration: cursor });
}

/** Stateless evaluation: reverse, skip and reload yield the same frame. */
export function evaluateTimeline(timeline: Timeline, progress: number): TimelineFrame {
  finite(progress, "progress");
  const p = clamp(progress), position = p * timeline.duration;
  let index = timeline.scenes.findIndex(scene => position < scene.end);
  if (index < 0) index = timeline.scenes.length - 1;
  const current = timeline.scenes[index]!;
  const transitioning = current.transitionDuration > 0 && position < current.start;
  const t = transitioning ? clamp((position - current.transitionStart) / current.transitionDuration) : null;
  const active = transitioning && t! < .5 ? index - 1 : index;
  const scenes = timeline.scenes.map((scene, i) => ({
    id: scene.id, index: i, progress: clamp((position - scene.start) / scene.duration),
    visible: i === index || (transitioning && i === index - 1),
    opacity: i === index ? 1 : 0, scale: 1, blur: 0, clip: 0,
  }));
  if (transitioning && t !== null) {
    const incoming = scenes[index]!, outgoing = scenes[index - 1]!;
    const q = ease(t, "smoothstep");
    outgoing.opacity = 1 - q;
    incoming.opacity = q;
    if (current.transitionType === "fade") {
      outgoing.opacity = 1 - clamp(t * 2);
      incoming.opacity = clamp((t - .5) * 2);
    } else if (current.transitionType === "mask") {
      outgoing.opacity = 1; incoming.opacity = 1; incoming.clip = (1 - q) * 100;
    } else if (current.transitionType === "zoom") {
      incoming.scale = 1.12 - q * .12; outgoing.scale = 1 + q * .08;
    } else if (current.transitionType === "blur") {
      incoming.blur = (1 - q) * 12; outgoing.blur = q * 12;
    }
  }
  return { progress: p, position, sceneIndex: active, sceneId: scenes[active]!.id, sceneProgress: scenes[active]!.progress, transitionProgress: t, scenes };
}

export function layerProgress(layer: LayerDefinition, progress: number): number {
  return ease(clamp((progress - (layer.start ?? 0)) / ((layer.end ?? 1) - (layer.start ?? 0))), layer.easing);
}
