import { TIME_WRAP_SECONDS, glslFloat, wholeCyclesPerWrap } from "./formations/shared";

/**
 * What the swarm does on top of whatever formation it is in, as plain functions: the reference
 * SWARM_MOTION_GLSL is written from, so it is tested without a GPU. Change a function and the
 * chunk together. Every length and speed here is a first guess, to be settled on the headset.
 */

/** The three bands as the swarm uses them: smoothed, each about 1.0 at average loudness. */
export interface SwarmAudio {
  bass: number;
  mid: number;
  treble: number;
}

export const AVERAGE_AUDIO: Readonly<SwarmAudio> = Object.freeze({ bass: 1, mid: 1, treble: 1 });

interface Place {
  x: number;
  y: number;
  z: number;
}

/** The furthest the drift carries a point from its place, along each axis. */
export const DRIFT_REACH_M = 0.06;
/** The currents never stop, so silence is calm and not frozen; and mids cannot whip them up without limit. */
export const MIN_DRIFT_SPEED = 0.3;
export const MAX_DRIFT_SPEED = 2.5;
/** How quickly the currents change across space, in radians a metre: eddies a few metres across. */
const DRIFT_WAVES = [1.7, 2.9] as const;
/** How long each current takes to come round at average mids. Unequal, so the pattern does not repeat by eye. */
const DRIFT_CYCLES_PER_WRAP = [wholeCyclesPerWrap(7), wholeCyclesPerWrap(11), wholeCyclesPerWrap(17)] as const;
/** Where in its cycle each of the six currents starts, so the three axes are not in step. */
const DRIFT_PHASES = [0, 1.3, 2.1, 0.7, 4.2, 5.9] as const;

/** How fast the drift clock runs for a (smoothed) mid level: 1 at average, clamped at both ends. */
export function driftSpeed(mid: number): number {
  if (!Number.isFinite(mid)) return 1;
  return Math.min(MAX_DRIFT_SPEED, Math.max(MIN_DRIFT_SPEED, mid));
}

/** One current: a sine across one axis of space that also turns with the drift clock. */
function current(across: number, wave: number, cyclesPerWrap: number, driftClock: number, phase: number): number {
  const turns = (cyclesPerWrap * driftClock) / TIME_WRAP_SECONDS;
  return Math.sin(wave * across + 2 * Math.PI * (turns - Math.floor(turns)) + phase);
}

/**
 * How far the drift has carried a point from its place in the formation. Each axis is moved by
 * two currents that vary across the other two axes, which is what makes the motion swirl
 * instead of sway: a small sum of sines, no noise texture. `driftClock` is not page time: it
 * runs faster with the mids (see swarmFrame.ts) and wraps as the shader's clock does, and every
 * current comes round a whole number of times in a wrap, so the restart moves nothing.
 */
export function driftOffset(place: Place, driftClock: number): Place {
  const [slow, quick] = DRIFT_WAVES;
  const [first, second, third] = DRIFT_CYCLES_PER_WRAP;
  const phases = DRIFT_PHASES;
  const half = DRIFT_REACH_M / 2;
  return {
    x: half * (current(place.y, slow, first, driftClock, phases[0]) + current(place.z, quick, second, driftClock, phases[1])),
    y: half * (current(place.z, slow, third, driftClock, phases[2]) + current(place.x, quick, first, driftClock, phases[3])),
    z: half * (current(place.x, slow, second, driftClock, phases[4]) + current(place.y, quick, third, driftClock, phases[5])),
  };
}

/** How fast a ripple travels outward from the swarm's centre. */
export const RIPPLE_SPEED_M_S = 3;
/** How long a ripple lasts. Two can be travelling at once: see swarmFrame.ts. */
export const RIPPLE_SECONDS = 1;
/** From the wave's crest to where it has no effect, ahead of it and behind. */
export const RIPPLE_WIDTH_M = 0.5;
/** How far the crest of a fresh ripple pushes a point outward. */
export const RIPPLE_PUSH_M = 0.1;
/**
 * How long a ripple takes to come up to strength. It starts at the centre, where the galaxy's
 * core and the fountain's base are: at full strength from its first frame it would throw those
 * points outward in one jump on every beat.
 */
export const RIPPLE_RISE_SECONDS = 0.1;

/**
 * How hard a ripple of this age pushes a point this far from the swarm's centre, 0 to 1. The
 * wave is a single crest travelling outward: nothing ahead of it, nothing behind, and weaker
 * the older it is, down to nothing as it ends. It starts from nothing too, so a wave neither
 * begins nor stops with a jump.
 */
export function rippleStrength(distanceFromCentre: number, ageSeconds: number): number {
  if (!(ageSeconds >= 0) || ageSeconds >= RIPPLE_SECONDS) return 0;
  const fromCrest = Math.abs(distanceFromCentre - RIPPLE_SPEED_M_S * ageSeconds);
  if (fromCrest >= RIPPLE_WIDTH_M) return 0;
  const crest = Math.cos((Math.PI / 2) * (fromCrest / RIPPLE_WIDTH_M));
  const dyingAway = 1 - ageSeconds / RIPPLE_SECONDS;
  const rising = smoothRise(ageSeconds / RIPPLE_RISE_SECONDS);
  return crest * crest * dyingAway * dyingAway * rising;
}

/** Smoothstep, clamped: 0 at the start, 1 from the end on, and gentle at both. */
function smoothRise(share: number): number {
  const clamped = Math.min(1, Math.max(0, share));
  return clamped * clamped * (3 - 2 * clamped);
}

/** Closer to the centre than this there is no outward to push along. */
const NO_OUTWARD_M = 1e-4;

/** How far the ripples travelling now push a point, outward from the swarm's centre. */
export function ripplePush(place: Place, centre: readonly [number, number, number], ages: readonly [number, number]): Place {
  const out = { x: place.x - centre[0], y: place.y - centre[1], z: place.z - centre[2] };
  const distance = Math.hypot(out.x, out.y, out.z);
  if (distance < NO_OUTWARD_M) return { x: 0, y: 0, z: 0 };
  const push = (RIPPLE_PUSH_M * (rippleStrength(distance, ages[0]) + rippleStrength(distance, ages[1]))) / distance;
  return { x: out.x * push, y: out.y * push, z: out.z * push };
}

const driftCurrentGlsl = (across: string, wave: number, cyclesPerWrap: number, phase: number) =>
  `sin(${glslFloat(wave)} * ${across} + FULL_TURN * fract(${glslFloat(cyclesPerWrap)} * share) + ${glslFloat(phase)})`;

// Written against FORMATION_SHARED_GLSL, for FULL_TURN, HALF_TURN and TIME_WRAP_SECONDS.
export const SWARM_MOTION_GLSL = /* glsl */ `
  uniform float driftClock;
  uniform vec3 rippleCentre;
  // The ages in seconds of the two newest ripples.
  uniform vec2 rippleAges;

  vec3 driftOffset(vec3 place) {
    float share = driftClock / TIME_WRAP_SECONDS;
    return ${glslFloat(DRIFT_REACH_M / 2)} * vec3(
      ${driftCurrentGlsl("place.y", DRIFT_WAVES[0], DRIFT_CYCLES_PER_WRAP[0], DRIFT_PHASES[0])}
        + ${driftCurrentGlsl("place.z", DRIFT_WAVES[1], DRIFT_CYCLES_PER_WRAP[1], DRIFT_PHASES[1])},
      ${driftCurrentGlsl("place.z", DRIFT_WAVES[0], DRIFT_CYCLES_PER_WRAP[2], DRIFT_PHASES[2])}
        + ${driftCurrentGlsl("place.x", DRIFT_WAVES[1], DRIFT_CYCLES_PER_WRAP[0], DRIFT_PHASES[3])},
      ${driftCurrentGlsl("place.x", DRIFT_WAVES[0], DRIFT_CYCLES_PER_WRAP[1], DRIFT_PHASES[4])}
        + ${driftCurrentGlsl("place.y", DRIFT_WAVES[1], DRIFT_CYCLES_PER_WRAP[2], DRIFT_PHASES[5])}
    );
  }

  float rippleStrength(float distanceFromCentre, float ageSeconds) {
    const float RIPPLE_SECONDS = ${glslFloat(RIPPLE_SECONDS)};
    const float RIPPLE_WIDTH_M = ${glslFloat(RIPPLE_WIDTH_M)};
    if (ageSeconds < 0.0 || ageSeconds >= RIPPLE_SECONDS) return 0.0;
    float fromCrest = abs(distanceFromCentre - ${glslFloat(RIPPLE_SPEED_M_S)} * ageSeconds);
    if (fromCrest >= RIPPLE_WIDTH_M) return 0.0;
    float crest = cos(0.5 * HALF_TURN * fromCrest / RIPPLE_WIDTH_M);
    float dyingAway = 1.0 - ageSeconds / RIPPLE_SECONDS;
    float rising = smoothstep(0.0, ${glslFloat(RIPPLE_RISE_SECONDS)}, ageSeconds);
    return crest * crest * dyingAway * dyingAway * rising;
  }

  vec3 ripplePush(vec3 place) {
    vec3 outward = place - rippleCentre;
    float distanceOut = length(outward);
    if (distanceOut < ${glslFloat(NO_OUTWARD_M)}) return vec3(0.0);
    float strength = rippleStrength(distanceOut, rippleAges.x) + rippleStrength(distanceOut, rippleAges.y);
    return outward * (${glslFloat(RIPPLE_PUSH_M)} * strength / distanceOut);
  }
`;
