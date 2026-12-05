export type Easing = "linear" | "ease-in" | "ease-out" | "ease-in-out" | "smoothstep";
export interface Keyframes {
  values: readonly number[];
  /** Strictly increasing offsets from 0 to 1, including both endpoints. */
  offsets?: readonly number[];
  easing?: Easing;
}
export type Track = number | readonly number[] | Keyframes;
export interface Motion {
  x?: Track; y?: Track; z?: Track;
  scale?: Track; scaleX?: Track; scaleY?: Track;
  rotate?: Track; rotateX?: Track; rotateY?: Track;
  opacity?: Track; blur?: Track;
}
export interface CameraOptions {
  x?: Track; y?: Track; z?: Track;
  zoom?: Track; rotate?: Track; rotateX?: Track; rotateY?: Track;
}
export interface LayerDefinition {
  id: string;
  /** Viewport-height parallax multiplier. 0 is stationary; 1 travels 25% of the stage height. */
  depth?: number;
  animate?: Motion;
  /** Local scene progress window, from 0 to 1. */
  start?: number;
  end?: number;
  easing?: Easing;
}
export type TransitionName = "cut" | "fade" | "dissolve" | "zoom" | "mask" | "blur";
export interface TransitionOptions {
  type: TransitionName;
  /** Additional scroll pixels before the incoming scene's own duration. Default 300. */
  duration?: number;
}
export interface SceneDefinition {
  id: string;
  /** Scroll distance in CSS pixels, not milliseconds. */
  duration: number;
  /** Incoming transition. Ignored on the first scene. */
  transition?: TransitionName | TransitionOptions;
  camera?: CameraOptions;
  layers?: readonly LayerDefinition[];
}
export interface CompiledScene extends SceneDefinition {
  start: number;
  end: number;
  transitionStart: number;
  transitionType: TransitionName;
  transitionDuration: number;
}
export interface Timeline {
  readonly scenes: readonly CompiledScene[];
  readonly duration: number;
}
export interface SceneFrame {
  id: string;
  index: number;
  progress: number;
  visible: boolean;
  opacity: number;
  scale: number;
  blur: number;
  /** Percent clipped from the right. */
  clip: number;
}
export interface TimelineFrame {
  progress: number;
  position: number;
  sceneIndex: number;
  sceneId: string;
  sceneProgress: number;
  transitionProgress: number | null;
  scenes: SceneFrame[];
}
export interface LayerOptions extends LayerDefinition { element: HTMLElement | string }
export interface SceneOptions extends Omit<SceneDefinition, "layers"> {
  element: HTMLElement | string;
  layers?: readonly LayerOptions[];
}
export interface DirectorEvents { update: TimelineFrame; scenechange: TimelineFrame }
export interface NavigationOptions { behavior?: "instant" | "smooth" }
export interface DirectorControls {
  getSnapshot(): TimelineFrame | null;
  seek(progress: number, options?: NavigationOptions): void;
  goTo(id: string, options?: NavigationOptions & { progress?: number }): void;
  refresh(): void;
  destroy(): void;
  on<K extends keyof DirectorEvents>(event: K, listener: (frame: DirectorEvents[K]) => void): () => void;
}
export interface DirectorOptions {
  scenes: readonly SceneOptions[];
  /** Omit for the window; an element must contain the director host. */
  scroller?: HTMLElement;
  /** Sticky stage height. Defaults to 100svh. */
  height?: number | string;
  reducedMotion?: "auto" | "always" | "never";
  onUpdate?: (frame: TimelineFrame) => void;
  onSceneChange?: (frame: TimelineFrame) => void;
}
