import { pulseScale } from "../particlePulse";
import type { SwarmAudio } from "../swarmMotion";

/**
 * What every formation shares: the clock, the result of a formation function, and the GLSL the
 * formation chunks are written against.
 *
 * Swarm space, in which every formation places itself, is fixed when the swarm is swapped in:
 * the origin is the floor under the viewer, y is up and -z is the way they were facing.
 */

/**
 * The clock handed to the shader starts again this often. A shader's numbers are 32-bit, and
 * seconds counted up through an evening lose the precision that keeps a fast point steady.
 * Every motion a formation has fits this a whole number of times, so the restart moves nothing.
 */
export const TIME_WRAP_SECONDS = 3600;

/** The clock as the shader gets it: page time, started again every wrap. */
export function wrappedClock(seconds: number): number {
  return ((seconds % TIME_WRAP_SECONDS) + TIME_WRAP_SECONDS) % TIME_WRAP_SECONDS;
}

/** The nearest whole number of cycles in one wrap of the clock to a cycle of this length; at least one. */
export function wholeCyclesPerWrap(secondsPerCycle: number): number {
  return Math.max(1, Math.round(TIME_WRAP_SECONDS / secondsPerCycle));
}

/** Where a formation puts a point, in swarm space, and how much of the point shows (0..1). */
export interface FormationPoint {
  x: number;
  y: number;
  z: number;
  brightness: number;
}

/**
 * What some formations need beyond the seeds, the clock and the audio levels. Kept apart from
 * those three so a formation that needs none of it can be called without it.
 */
export interface FormationExtras {
  /** How high the viewer's head was above the floor when the swarm was placed. */
  headHeight: number;
  /** The newest waveform at a share (0..1) of the way along it: -1 to 1, 0 at rest. */
  wave: (along: number) => number;
  /** How far the rain's clock is being held back: see rain.ts. */
  heldSeconds: number;
}

/** A standing viewer, no sound and nothing held: what the reference functions assume unless told. */
export const RESTING_EXTRAS: Readonly<FormationExtras> = Object.freeze({
  headHeight: 1.6,
  wave: () => 0,
  heldSeconds: 0,
});

/** The bass as formations use it for their reach: the clamped pulse, 1 at average loudness. */
export function bassPulse(audio: SwarmAudio): number {
  return pulseScale(audio.bass);
}

/**
 * A share of the way round something closed, as a place along the waveform: there and back, so
 * the two ends of the waveform never meet at a seam. 0 at shares 0 and 1, 1 half way round.
 */
export function thereAndBack(share: number): number {
  return 1 - Math.abs(1 - 2 * (share - Math.floor(share)));
}

/** A number as GLSL wants a float written: always with a decimal point or an exponent. */
export function glslFloat(value: number): string {
  return Number.isInteger(value) ? value.toFixed(1) : String(value);
}

// The names here are the ones the TypeScript twins use, so a chunk reads like its reference.
// `bassPulse` is pulseScale() of the smoothed bass, worked out once per frame on the processor.
export const FORMATION_SHARED_GLSL = /* glsl */ `
  const float FULL_TURN = 6.28318531;
  const float HALF_TURN = 3.14159265;
  const float TIME_WRAP_SECONDS = ${glslFloat(TIME_WRAP_SECONDS)};

  uniform sampler2D waveform;
  uniform float newestRow;
  uniform float headHeight;
  uniform float bassPulse;
  // FormationExtras.heldSeconds for the evaluation under way. The shader's main sets it before
  // each: the place now and the place a moment earlier are worked out with different holds.
  float heldSeconds;

  struct PointSeeds {
    float rise;
    float turn;
    float depth;
    float phase;
    float lane;
    float stagger;
  };

  // seeds.ts has the reference for this.
  vec3 unitDirection(PointSeeds seeds) {
    float height = 1.0 - 2.0 * seeds.rise;
    float angle = FULL_TURN * seeds.turn;
    float ringRadius = sqrt(max(0.0, 1.0 - height * height));
    return vec3(ringRadius * cos(angle), height, ringRadius * sin(angle));
  }

  float thereAndBack(float share) {
    return 1.0 - abs(1.0 - 2.0 * fract(share));
  }

  // The newest waveform, -1 to 1. The texture has no mipmaps and a vertex shader has no
  // derivatives to choose a level from, so the level is named. A custom shader does not get the
  // texture's offset applied for it (see waveform.ts), hence newestRow.
  float waveAt(float along) {
    return (textureLod(waveform, vec2(along, newestRow), 0.0).r * 255.0 - 128.0) / 127.0;
  }
`;
