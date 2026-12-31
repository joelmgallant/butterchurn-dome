import { MAX_SURFACES, dot, type Surface, type Vector } from "../room/surfaces";
import { glslFloat } from "./formations/shared";

/**
 * Landing: a point that reaches a real flat surface splashes on it and is gone. Nothing is
 * remembered per point: each frame a point is in front of every surface (untouched), in a thin
 * band just behind one (drawn on the surface, as a splash), or deeper (not drawn). Plain
 * functions here are the reference LANDING_GLSL is written from: change them together. Every
 * number is a first guess, to be settled on the headset.
 */

/** How far behind a surface a point is still drawn, as a splash on the surface. */
export const SPLASH_DEPTH_M = 0.15;
/** How far along the surface a splash has spread by the time it has faded out. */
export const SPLASH_SPREAD_M = 0.12;
/** At the moment of crossing, this many times the point's own colour is added to it. */
export const SPLASH_FLASH_GAIN = 2;
/** At the moment of crossing, the point is drawn this many of its own widths wider. */
export const SPLASH_FLASH_GROWTH = 1;
/**
 * How much nearer than it is a splash is taken to be when the room's depth is asked whether it
 * is hidden (see swarmHiding.ts). A splash is drawn exactly on a real surface, which is exactly
 * where the depth picture puts that surface, give or take its noise and the room setup's error:
 * without this the surface would hide its own splashes whenever the depth read a little near.
 */
export const SPLASH_HIDE_SLACK_M = 0.1;

/**
 * How far in front of the surface the place is (negative: behind), or null when its foot on
 * the surface's plane is outside the rectangle. Behind has no limit: under a tabletop is
 * behind the table all the way to the floor.
 */
export function distanceInFront(place: Vector, surface: Surface): number | null {
  const fromCentre: Vector = [place[0] - surface.centre[0], place[1] - surface.centre[1], place[2] - surface.centre[2]];
  if (Math.abs(dot(fromCentre, surface.across)) > surface.halfAcross) return null;
  if (Math.abs(dot(fromCentre, surface.up)) > surface.halfUp) return null;
  return dot(fromCentre, surface.normal);
}

export interface Landing {
  /** Where the point is drawn, in world space. */
  place: Vector;
  /** How much of the point shows, 0 to 1. */
  shown: number;
  /** How much of a splash's flash the point has: 1 as it crosses, 0 away from a splash. */
  flash: number;
}

/**
 * Where the point is drawn and how. `spreadTurn` is the point's own direction over a surface,
 * in turns; `landAmount` is how much the rule applies (see landAmount()). Of the surfaces the
 * point is behind, the one it is least far behind is the one it has just come through.
 */
export function landPoint(place: Vector, surfaces: readonly Surface[], spreadTurn: number, landAmount: number): Landing {
  const untouched: Landing = { place, shown: 1, flash: 0 };
  if (landAmount <= 0) return untouched;
  let reached: Surface | null = null;
  let nearest = -Infinity;
  for (const surface of surfaces.slice(0, MAX_SURFACES)) {
    const inFront = distanceInFront(place, surface);
    if (inFront === null || inFront >= 0 || inFront <= nearest) continue;
    nearest = inFront;
    reached = surface;
  }
  if (!reached) return untouched;
  const through = -nearest / SPLASH_DEPTH_M;
  if (through >= 1) return { place, shown: 1 - landAmount, flash: 0 };
  const turn = 2 * Math.PI * spreadTurn;
  const spread = SPLASH_SPREAD_M * through;
  const { normal, across, up } = reached;
  const landedAlong = (axis: number) =>
    place[axis] - nearest * normal[axis] + (across[axis] * Math.cos(turn) + up[axis] * Math.sin(turn)) * spread;
  const mixed = (axis: number) => place[axis] + (landedAlong(axis) - place[axis]) * landAmount;
  return { place: [mixed(0), mixed(1), mixed(2)], shown: 1 - landAmount * through, flash: landAmount * (1 - through) };
}

/** Whether the room has done anything to the point. Such a point is not drawn as a streak. */
export function landingTouched(landing: Pick<Landing, "shown" | "flash">): boolean {
  return landing.flash > 0 || landing.shown < 1;
}

/**
 * How far towards the viewer a point is moved for the hiding test alone, in metres: the slack
 * for a point drawn on a surface as a splash, nothing for any other. A splash still hides
 * behind anything nearer than the slack in front of its own surface.
 */
export function hidingSlack(landing: Pick<Landing, "flash">): number {
  return landing.flash > 0 ? SPLASH_HIDE_SLACK_M : 0;
}

/** How much brighter a splashing point's colour is drawn: 1 is untouched. */
export function splashGain(flash: number): number {
  return 1 + SPLASH_FLASH_GAIN * flash;
}

/** How much wider a splashing point is drawn: 1 is untouched. */
export function splashGrowth(flash: number): number {
  return 1 + SPLASH_FLASH_GROWTH * flash;
}

/**
 * How much the landing rule applies: the room amount, so it fades with the room toggle, when
 * landing is on and there is a surface to land on. At 0 the swarm is exactly as without it.
 */
export function landAmount(room: number, land: boolean, surfaceCount: number): number {
  return land && surfaceCount > 0 ? room : 0;
}

// Written against FORMATION_SHARED_GLSL, for FULL_TURN. The surfaces are in world space, so
// the place handed in must be too: swarm space is wherever the swarm happened to be placed.
export const LANDING_GLSL = /* glsl */ `
  const int MAX_SURFACES = ${MAX_SURFACES};
  const float SPLASH_DEPTH_M = ${glslFloat(SPLASH_DEPTH_M)};
  const float SPLASH_SPREAD_M = ${glslFloat(SPLASH_SPREAD_M)};

  uniform int surfaceCount;
  uniform vec3 surfaceCentres[MAX_SURFACES];
  uniform vec3 surfaceNormals[MAX_SURFACES];
  uniform vec3 surfaceAcrosses[MAX_SURFACES];
  uniform vec3 surfaceUps[MAX_SURFACES];
  // x is halfAcross and y is halfUp.
  uniform vec2 surfaceHalves[MAX_SURFACES];
  // landAmount(), worked out once per frame on the processor.
  uniform float landAmount;

  struct Landing {
    vec3 place;
    float shown;
    float flash;
  };

  // landPoint(), with distanceInFront() written into its loop.
  Landing landPoint(vec3 place, float spreadTurn) {
    Landing untouched = Landing(place, 1.0, 0.0);
    if (landAmount <= 0.0) return untouched;
    int reached = -1;
    float nearest = -1.0e9;
    for (int index = 0; index < MAX_SURFACES; index++) {
      if (index >= surfaceCount) break;
      vec3 fromCentre = place - surfaceCentres[index];
      if (abs(dot(fromCentre, surfaceAcrosses[index])) > surfaceHalves[index].x) continue;
      if (abs(dot(fromCentre, surfaceUps[index])) > surfaceHalves[index].y) continue;
      float inFront = dot(fromCentre, surfaceNormals[index]);
      if (inFront >= 0.0 || inFront <= nearest) continue;
      nearest = inFront;
      reached = index;
    }
    if (reached < 0) return untouched;
    float through = -nearest / SPLASH_DEPTH_M;
    if (through >= 1.0) return Landing(place, 1.0 - landAmount, 0.0);
    float turn = FULL_TURN * spreadTurn;
    vec3 along = surfaceAcrosses[reached] * cos(turn) + surfaceUps[reached] * sin(turn);
    vec3 landed = place - nearest * surfaceNormals[reached] + along * SPLASH_SPREAD_M * through;
    return Landing(mix(place, landed, landAmount), 1.0 - landAmount * through, landAmount * (1.0 - through));
  }

  bool landingTouched(Landing landing) {
    return landing.flash > 0.0 || landing.shown < 1.0;
  }

  float hidingSlack(Landing landing) {
    return landing.flash > 0.0 ? ${glslFloat(SPLASH_HIDE_SLACK_M)} : 0.0;
  }

  float splashGain(float flash) {
    return 1.0 + ${glslFloat(SPLASH_FLASH_GAIN)} * flash;
  }

  float splashGrowth(float flash) {
    return 1.0 + ${glslFloat(SPLASH_FLASH_GROWTH)} * flash;
  }
`;
