import { pulseScale } from "./particlePulse";

/**
 * The vortex's motion as plain functions: the reference the vertex shader in vortex.ts is
 * written from, so the orbits are tested without a GPU. Change the two together.
 */

/** Nothing orbits nearer the viewer than this: out of the face, and past an outstretched hand. */
export const INNER_RADIUS_M = 0.8;
/** The disc's outer edge: about the far wall of a room. */
export const OUTER_RADIUS_M = 3.5;
/** The disc's depth from its lowest point to its highest, bob included. */
export const THICKNESS_M = 1.5;
/** How far a point rises and falls about its resting height. */
export const BOB_REACH_M = 0.1;
/** How long the innermost points take to go once round. Slow: the viewer is standing inside it. */
export const INNER_TURN_SECONDS = 12;
/**
 * The clock handed to the shader starts again this often. A shader's numbers are 32-bit, and
 * seconds counted up through an evening lose the precision that keeps an orbit smooth. Every
 * point makes a whole number of turns and bobs in this time, so the restart moves nothing.
 */
export const TIME_WRAP_SECONDS = 3600;
/** Whole bobs in one wrap of the clock: one every eight seconds. */
export const BOB_CYCLES_PER_WRAP = 450;
/** How much of the bass pulse reaches the radius: the disc breathes, it does not pump. */
const WIDEN_SHARE = 0.25;

/** What a point is given once, at creation. */
export interface VortexOrbit {
  /** Metres from the vertical axis through the viewer, at average bass. */
  radius: number;
  /** Resting height relative to the middle of the disc. */
  height: number;
  /** Where round the axis it starts, as a share of a turn (0..1). */
  startTurn: number;
  /** Whole turns it makes in one wrap of the clock. */
  turnsPerWrap: number;
  /** Where in its bob it starts, 0..1. */
  bobPhase: number;
}

/**
 * Angular speed falls in proportion to radius, so every point moves along its circle at about
 * the same pace and the inner ones go round soonest. Rounded to whole turns per wrap, and at
 * least one, so no point stands still.
 */
export function turnsPerWrapFor(radius: number): number {
  const innerTurns = TIME_WRAP_SECONDS / INNER_TURN_SECONDS;
  return Math.max(1, Math.round((innerTurns * INNER_RADIUS_M) / radius));
}

/** The clock as the shader gets it: how far through the current wrap, 0 up to (not including) 1. */
export function wrapShare(seconds: number): number {
  const wrapped = ((seconds % TIME_WRAP_SECONDS) + TIME_WRAP_SECONDS) % TIME_WRAP_SECONDS;
  return wrapped / TIME_WRAP_SECONDS;
}

/** The radius multiplier for a (smoothed) bass level: 1 at average loudness, and never far from it. */
export function vortexWiden(smoothedBass: number): number {
  return 1 + (pulseScale(smoothedBass) - 1) * WIDEN_SHARE;
}

/** Where a point is, relative to the centre of the disc: x, height, z. */
export function vortexPoint(orbit: VortexOrbit, seconds: number, smoothedBass: number): [number, number, number] {
  const share = wrapShare(seconds);
  const angle = 2 * Math.PI * (orbit.turnsPerWrap * share + orbit.startTurn);
  const bob = BOB_REACH_M * Math.sin(2 * Math.PI * (BOB_CYCLES_PER_WRAP * share + orbit.bobPhase));
  const radius = orbit.radius * vortexWiden(smoothedBass);
  return [radius * Math.cos(angle), orbit.height + bob, radius * Math.sin(angle)];
}
