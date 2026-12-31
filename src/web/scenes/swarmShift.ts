import { glslFloat } from "./formations/shared";
import type { FormationName } from "./types";

/** How long the swarm takes to flow from one formation to another. */
export const SHIFT_SECONDS = 2;
/**
 * The share of a shift over which points set off, each at its own moment. The rest is what
 * every point has to make its own journey in.
 */
export const STAGGER_SHARE = 0.35;

/**
 * Where the swarm is between formations. Settled, `from` and `to` are the same and `progress`
 * is 1. A request during a shift waits in `waiting`; only the latest is kept.
 */
export interface ShiftState {
  from: FormationName;
  to: FormationName;
  /** How far through the shift, 0 to 1. */
  progress: number;
  waiting: FormationName | null;
}

export function settledAt(formation: FormationName): ShiftState {
  return { from: formation, to: formation, progress: 1, waiting: null };
}

export function isShifting(state: ShiftState): boolean {
  return state.progress < 1;
}

/**
 * A shift in flight is never turned round or cut short: the points would have to jump. So a
 * request made during one waits for it to finish, and a newer request replaces one waiting.
 */
export function requestShift(state: ShiftState, formation: FormationName): ShiftState {
  if (isShifting(state)) return { ...state, waiting: formation === state.to ? null : formation };
  if (formation === state.to) return state;
  return { from: state.to, to: formation, progress: 0, waiting: null };
}

export function advanceShift(state: ShiftState, deltaSeconds: number): ShiftState {
  if (!isShifting(state) || !(deltaSeconds > 0)) return state;
  const progress = state.progress + deltaSeconds / SHIFT_SECONDS;
  if (progress < 1) return { ...state, progress };
  // A long frame ends the shift and no more: the waiting one is seen from its start.
  return state.waiting ? requestShift(settledAt(state.to), state.waiting) : settledAt(state.to);
}

/** Smoothstep: away from rest gently and into rest gently. */
export function shiftEase(progress: number): number {
  const clamped = Math.min(1, Math.max(0, progress));
  return clamped * clamped * (3 - 2 * clamped);
}

/**
 * How far one point is along its journey from its old place to its new one, 0 to 1. Each point
 * sets off a little earlier or later by its `stagger` seed and all arrive by the end. The
 * reference SHIFT_GLSL is written from: change the two together.
 */
export function pointShiftShare(progress: number, stagger: number): number {
  return shiftEase((progress - stagger * STAGGER_SHARE) / (1 - STAGGER_SHARE));
}

export const SHIFT_GLSL = /* glsl */ `
  float pointShiftShare(float progress, float stagger) {
    const float STAGGER_SHARE = ${glslFloat(STAGGER_SHARE)};
    return smoothstep(0.0, 1.0, (progress - stagger * STAGGER_SHARE) / (1.0 - STAGGER_SHARE));
  }
`;
