import type * as THREE from "three";
import { nextScene, type DomeScene, type FrameInfo, type SceneName } from "./scenes/types";

/** Each half of a transition: out to black, then back. */
export const FADE_SECONDS = 0.5;

export type TransitionPhase = "idle" | "fadingOut" | "fadingIn";

export interface TransitionState {
  /** The scene being drawn. */
  current: SceneName;
  /** The scene being headed for; the same as `current` once it has been swapped in. */
  target: SceneName;
  phase: TransitionPhase;
  /** How far through the phase, 0 to 1. Always 0 while idle. */
  progress: number;
}

export type TransitionEvent =
  | { type: "request"; scene: SceneName }
  /** The scene after the one being headed for, so two quick presses move two scenes on. */
  | { type: "next" }
  | { type: "tick"; delta: number };

export function idleAt(scene: SceneName): TransitionState {
  return { current: scene, target: scene, phase: "idle", progress: 0 };
}

/** How much of the picture shows: 1 outside a transition, 0 at the moment of the swap. */
export function brightness(state: TransitionState): number {
  if (state.phase === "idle") return 1;
  return state.phase === "fadingOut" ? 1 - state.progress : state.progress;
}

function requestScene(state: TransitionState, scene: SceneName): TransitionState {
  if (scene === state.target) return state;
  // Turning round keeps the brightness where it is, so a change of mind never makes the picture jump.
  const turnedRound = 1 - state.progress;
  switch (state.phase) {
    case "idle":
      return { ...state, target: scene, phase: "fadingOut", progress: 0 };
    case "fadingOut":
      // A new target replaces the old one; it is swapped in at black. Asking for the scene still
      // showing needs no swap at all, so it fades straight back in.
      if (scene === state.current) return { ...state, target: scene, phase: "fadingIn", progress: turnedRound };
      return { ...state, target: scene };
    case "fadingIn":
      return { ...state, target: scene, phase: "fadingOut", progress: turnedRound };
  }
}

function advance(state: TransitionState, delta: number): TransitionState {
  if (state.phase === "idle" || !(delta > 0)) return state;
  const progress = state.progress + delta / FADE_SECONDS;
  if (progress < 1) return { ...state, progress };
  // A long frame ends the phase and no more. Time left over is dropped, so the swap always
  // happens on a fully black frame.
  if (state.phase === "fadingOut") return { ...state, current: state.target, phase: "fadingIn", progress: 0 };
  return idleAt(state.current);
}

/** The whole transition state machine. Pure, so it is tested without three.js. */
export function reduce(state: TransitionState, event: TransitionEvent): TransitionState {
  switch (event.type) {
    case "request":
      return requestScene(state, event.scene);
    case "next":
      return requestScene(state, nextScene(state.target));
    case "tick":
      return advance(state, event.delta);
  }
}

/**
 * What a song change asks of the state machine: the step the next-scene button takes, so the
 * two share one order, or nothing when the page was opened with `auto=0`.
 */
export function eventForTrack(autoScene: boolean): TransitionEvent | null {
  return autoScene ? { type: "next" } : null;
}

export interface SceneManagerOptions {
  /** Where the scene being drawn is attached. */
  root: THREE.Object3D;
  initial: SceneName;
  /** Move to the next scene when the song changes. */
  autoScene: boolean;
  createScene(name: SceneName): DomeScene;
  /** Called with the starting scene, and again each time another is swapped in. */
  onSceneChange(name: SceneName): void;
}

/**
 * Applies the state machine to the scene graph. Scenes are built on first use and kept, so
 * later switches are instant, and only the current one is attached: one scene drawn at a time.
 */
export function createSceneManager(options: SceneManagerOptions) {
  const { root, initial, autoScene, createScene, onSceneChange } = options;
  const built = new Map<SceneName, DomeScene>();

  function sceneNamed(name: SceneName): DomeScene {
    const existing = built.get(name);
    if (existing) return existing;
    const scene = createScene(name);
    built.set(name, scene);
    return scene;
  }

  let state = idleAt(initial);
  // Set by a swap. The frame that draws a scene for the first time builds it and compiles its
  // shader, and can take many times a normal frame; that time arrives as the next frame's
  // delta. Counted as fade, it would bring the scene in half lit or all at once, so it is dropped.
  let justSwapped = false;
  let attached = sceneNamed(initial);
  root.add(attached.object);
  onSceneChange(initial);

  function apply(event: TransitionEvent) {
    const previous = state.current;
    state = reduce(state, event);
    if (state.current === previous) return;
    root.remove(attached.object);
    attached = sceneNamed(state.current);
    root.add(attached.object);
    justSwapped = true;
    onSceneChange(state.current);
  }

  return {
    current: (): SceneName => state.current,
    brightness: (): number => brightness(state),
    request: (scene: SceneName) => apply({ type: "request", scene }),
    next: () => apply({ type: "next" }),
    /**
     * Attaches the scene being drawn afresh, which is what its anchor watches for: on its next
     * update it is placed again from where the viewer is then. For when the viewer's pose has
     * jumped without a scene change, as it does when a headset session starts or ends.
     */
    placeAgain() {
      root.remove(attached.object);
      root.add(attached.object);
    },
    /** Call when the source reports a new song. */
    trackChanged() {
      const event = eventForTrack(autoScene);
      if (event) apply(event);
    },
    /** Call once per frame: moves any transition on, then updates the scene being drawn. */
    update(frame: FrameInfo) {
      if (justSwapped) justSwapped = false;
      else apply({ type: "tick", delta: frame.delta });
      attached.update(frame);
    },
  };
}

export type SceneManager = ReturnType<typeof createSceneManager>;
