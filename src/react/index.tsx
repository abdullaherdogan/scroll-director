"use client";

import { createContext, createElement, forwardRef, useContext, useEffect, useId, useImperativeHandle, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { createDirector } from "../dom/director.js";
import type { CameraOptions, DirectorControls, DirectorEvents, DirectorOptions, LayerDefinition, LayerOptions, SceneDefinition, SceneOptions, TimelineFrame } from "../core/types.js";

interface SceneRecord {
  element: HTMLElement | null;
  definition: Omit<SceneDefinition, "layers" | "camera">;
  layers: Map<string, LayerOptions>;
  cameras: Map<string, CameraOptions>;
}
interface Registry { scenes: Set<SceneRecord>; schedule: () => void }
const DirectorContext = createContext<Registry | null>(null);
const SceneContext = createContext<SceneRecord | null>(null);
type ViewProps = { children?: ReactNode; className?: string; style?: CSSProperties };
export type DirectorProps = Omit<DirectorOptions, "scenes"> & ViewProps & { id?: string; onError?: (error: Error) => void };
export type SceneProps = Omit<SceneDefinition, "layers" | "camera" | "id"> & ViewProps & { id?: string; label?: string };
export type LayerProps = Omit<LayerDefinition, "id"> & ViewProps & { id?: string };
export type DirectorHandle = DirectorControls;

/** React owns the markup. The same engine writes only its dedicated animation wrappers. */
export const Director = forwardRef<DirectorHandle, DirectorProps>(function Director(props, ref) {
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<DirectorControls | null>(null);
  const callbacks = useRef(props);
  const [error, setError] = useState<Error | null>(null);
  const registry = useMemo<Registry>(() => ({ scenes: new Set(), schedule: () => {} }), []);
  const subscriptions = useRef(new Map<keyof DirectorEvents, Set<(frame: TimelineFrame) => void>>());
  useEffect(() => { callbacks.current = props; });
  useImperativeHandle(ref, () => ({
    getSnapshot: () => instance.current?.getSnapshot() ?? null,
    seek: (progress, options) => instance.current?.seek(progress, options),
    goTo: (id, options) => instance.current?.goTo(id, options),
    refresh: () => instance.current?.refresh(),
    destroy: () => { instance.current?.destroy(); instance.current = null; },
    on(event, listener) {
      let group = subscriptions.current.get(event);
      if (!group) { group = new Set(); subscriptions.current.set(event, group); }
      group.add(listener);
      return () => group.delete(listener);
    },
  }), []);
  useEffect(() => {
    let active = true, queued = false, signature = "";
    let previousElements: HTMLElement[] = [];
    const emit = (event: keyof DirectorEvents, frame: TimelineFrame) => {
      for (const listener of subscriptions.current.get(event) ?? []) listener(frame);
      if (event === "update") callbacks.current.onUpdate?.(frame);
      else callbacks.current.onSceneChange?.(frame);
    };
    const flush = () => {
      queued = false;
      if (!active || !host.current) return;
      try {
        const records = [...registry.scenes].filter(record => record.element?.isConnected)
          .sort((a, b) => a.element!.compareDocumentPosition(b.element!) & 2 ? 1 : -1);
        // Child effects may be replaying in Strict Mode. A later registration schedules the mount.
        if (!records.length) { instance.current?.destroy(); instance.current = null; signature = ""; previousElements = []; return; }
        const scenes: SceneOptions[] = records.map(record => {
          if (record.cameras.size > 1) throw new Error(`Scene ${record.definition.id} has more than one Camera.`);
          return { ...record.definition, element: record.element!, camera: [...record.cameras.values()][0], layers: [...record.layers.values()] };
        });
        const elements = scenes.flatMap(scene => [scene.element as HTMLElement, ...(scene.layers ?? []).map(layer => layer.element as HTMLElement)]);
        const next = JSON.stringify(scenes.map(({ element: _, layers, ...scene }) => ({ ...scene, layers: layers?.map(({ element: __, ...layer }) => layer) })));
        if (signature === next && instance.current && previousElements.length === elements.length && previousElements.every((element, i) => element === elements[i])) return;
        const view = host.current.ownerDocument.defaultView!;
        const target = props.scroller ?? view;
        const position = props.scroller ? props.scroller.scrollTop : view.scrollY;
        const reconnecting = instance.current !== null;
        instance.current?.destroy();
        instance.current = null;
        instance.current = createDirector(host.current, {
          scenes, height: props.height, scroller: props.scroller, reducedMotion: props.reducedMotion,
          onUpdate: frame => emit("update", frame), onSceneChange: frame => emit("scenechange", frame),
        });
        if (reconnecting) {
          // Rebuilding the scroll track must not let scroll anchoring move the reader.
          target.scrollTo({ top: position, behavior: "instant" });
          instance.current.refresh();
        }
        signature = next; previousElements = elements;
      } catch (failure) {
        const caught = failure instanceof Error ? failure : new Error(String(failure));
        if (callbacks.current.onError) callbacks.current.onError(caught);
        else setError(caught);
      }
    };
    registry.schedule = () => {
      if (queued || !active) return;
      queued = true; queueMicrotask(flush);
    };
    flush();
    return () => {
      active = false; registry.schedule = () => {};
      instance.current?.destroy(); instance.current = null;
    };
  }, [registry, props.height, props.scroller, props.reducedMotion]);
  if (error) throw error;
  return createElement(DirectorContext.Provider, { value: registry },
    createElement("div", { ref: host, id: props.id, className: `sd-director ${props.className ?? ""}`.trim(), style: props.style },
      createElement("div", { "data-sd-stage": "", className: "sd-stage" }, props.children)));
});

export function Scene(props: SceneProps) {
  const director = useContext(DirectorContext);
  if (!director) throw new Error("Scene must be inside Director.");
  const generated = useId(), id = props.id ?? generated;
  const element = useRef<HTMLElement>(null);
  const record = useMemo<SceneRecord>(() => ({ element: null, definition: { id, duration: props.duration }, layers: new Map(), cameras: new Map() }), [id]);
  const signature = JSON.stringify({ id, duration: props.duration, transition: props.transition });
  useEffect(() => {
    record.element = element.current;
    record.definition = { id, duration: props.duration, transition: props.transition };
    director.scenes.add(record); director.schedule();
    return () => { director.scenes.delete(record); director.schedule(); };
  }, [director, record, signature]);
  return createElement(SceneContext.Provider, { value: record },
    createElement("section", { ref: element, id: props.id, "aria-label": props.label, className: `sd-scene ${props.className ?? ""}`.trim(), style: props.style },
      createElement("div", { "data-sd-world": "", className: "sd-world" }, props.children)));
}

export function Layer(props: LayerProps) {
  const scene = useContext(SceneContext), director = useContext(DirectorContext);
  if (!scene || !director) throw new Error("Layer must be inside Scene.");
  const generated = useId(), id = props.id ?? generated;
  const element = useRef<HTMLDivElement>(null);
  const { children: _, className: __, style: ___, ...definition } = props;
  const signature = JSON.stringify({ ...definition, id });
  useEffect(() => {
    scene.layers.set(id, { ...definition, id, element: element.current! }); director.schedule();
    return () => { scene.layers.delete(id); director.schedule(); };
  }, [director, scene, id, signature]);
  return createElement("div", { ref: element, id: props.id, "data-sd-layer": "", className: `sd-layer ${props.className ?? ""}`.trim(), style: props.style }, props.children);
}

export function Camera(props: CameraOptions) {
  const scene = useContext(SceneContext), director = useContext(DirectorContext), id = useId();
  if (!scene || !director) throw new Error("Camera must be inside Scene.");
  const signature = JSON.stringify(props);
  useEffect(() => {
    scene.cameras.set(id, props); director.schedule();
    return () => { scene.cameras.delete(id); director.schedule(); };
  }, [director, scene, id, signature]);
  return null;
}

export type { CameraOptions, DirectorControls, TimelineFrame, SceneDefinition, LayerDefinition, Motion, Track, Keyframes, TransitionOptions, TransitionName } from "../core/types.js";
