import { TIME_WRAP_SECONDS, glslFloat, wholeCyclesPerWrap } from "./formations/shared";

/**
 * How the swarm's points differ from one another in any formation: size and twinkle. Plain
 * functions, the reference SWARM_LOOK_GLSL is written from, so they are tested without a GPU.
 * Change a function and the chunk together. Every number here is a first guess, to be settled
 * on the headset.
 */

/** The smallest and largest a point is drawn, as multiples of its formation's point width. */
export const MIN_POINT_SCALE = 0.6;
export const MAX_POINT_SCALE = 3;
/**
 * How strongly sizes lean towards small. With these limits, 5 puts the average multiplier at
 * exactly 1: the minimum plus the range over (skew + 1).
 */
const SIZE_SKEW = 5;

/**
 * A point's size multiplier, from its seed: most points small and a few large, averaging 1 so
 * the swarm as a whole is drawn about as wide as before.
 */
export function pointScale(sizeSeed: number): number {
  return MIN_POINT_SCALE + (MAX_POINT_SCALE - MIN_POINT_SCALE) * sizeSeed ** SIZE_SKEW;
}

/** The treble level, as a multiple of its average, at which the twinkle is at its strongest. */
export const TWINKLE_FULL_TREBLE = 2;
/** How long a point's twinkle cycle is: it can flash once in each. */
export const TWINKLE_SECONDS = 0.9;
/** The brightest flash adds this many times the point's own colour to it. */
export const MAX_TWINKLE_GAIN = 2.5;
/** At full strength, how much of the range of a point's cycle counts as its flash. */
const MAX_TWINKLE_SHARE = 0.35;
const TWINKLE_CYCLES_PER_WRAP = wholeCyclesPerWrap(TWINKLE_SECONDS);

/**
 * How strong the twinkle is for a (smoothed) treble level, 0 to 1. Nothing up to the treble's
 * own average: silence reaches the page as average in every band, and it must not sparkle.
 */
export function twinkleStrength(treble: number): number {
  if (!Number.isFinite(treble)) return 0;
  return Math.min(1, Math.max(0, (treble - 1) / (TWINKLE_FULL_TREBLE - 1)));
}

function smoothstep(from: number, to: number, value: number): number {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
}

/**
 * How much brighter a point is drawn at this moment: 1 is untouched. Each point runs through
 * its own cycle, started at its seed, and flashes near the top of it. More treble widens the
 * part of the cycle that counts, so more points are flashing at once, and brightens the flash.
 */
export function twinkle(twinkleSeed: number, clock: number, treble: number): number {
  const strength = twinkleStrength(treble);
  if (strength <= 0) return 1;
  const cycles = (TWINKLE_CYCLES_PER_WRAP * clock) / TIME_WRAP_SECONDS + twinkleSeed;
  const through = 0.5 + 0.5 * Math.sin(2 * Math.PI * (cycles - Math.floor(cycles)));
  return 1 + MAX_TWINKLE_GAIN * strength * smoothstep(1 - MAX_TWINKLE_SHARE * strength, 1, through);
}

// Written against FORMATION_SHARED_GLSL, for FULL_TURN and TIME_WRAP_SECONDS. `twinkleStrength`
// is twinkleStrength() of the smoothed treble, worked out once per frame on the processor.
export const SWARM_LOOK_GLSL = /* glsl */ `
  uniform float twinkleStrength;

  float pointScale(float sizeSeed) {
    return mix(${glslFloat(MIN_POINT_SCALE)}, ${glslFloat(MAX_POINT_SCALE)}, pow(sizeSeed, ${glslFloat(SIZE_SKEW)}));
  }

  float twinkle(float twinkleSeed, float clock) {
    if (twinkleStrength <= 0.0) return 1.0;
    float cycles = ${glslFloat(TWINKLE_CYCLES_PER_WRAP)} * clock / TIME_WRAP_SECONDS + twinkleSeed;
    float through = 0.5 + 0.5 * sin(FULL_TURN * fract(cycles));
    float flash = smoothstep(1.0 - ${glslFloat(MAX_TWINKLE_SHARE)} * twinkleStrength, 1.0, through);
    return 1.0 + ${glslFloat(MAX_TWINKLE_GAIN)} * twinkleStrength * flash;
  }
`;
