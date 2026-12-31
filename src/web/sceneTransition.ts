import { isFormationName, nextScene, type FormationName, type SceneName } from "./scenes/types";

/**
 * The scene transition as a state machine. Pure, so it is tested without three.js; the scene
 * manager applies it to the scene graph.
 */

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

/**
 * A step between two of the swarm's formations. The swarm is what is being drawn and it flows
 * to its new shape in full view, so there is nothing to hide: the scene changes at once, a fade
 * in carries on, and a fade out to some other scene turns round from where it had got to.
 */
function flowTo(state: TransitionState, formation: FormationName): TransitionState {
  const flowing = { ...state, current: formation, target: formation };
  return state.phase === "fadingOut" ? { ...flowing, phase: "fadingIn", progress: 1 - state.progress } : flowing;
}

function requestScene(state: TransitionState, scene: SceneName): TransitionState {
  if (scene === state.target) return state;
  if (isFormationName(scene) && isFormationName(state.current)) return flowTo(state, scene);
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
