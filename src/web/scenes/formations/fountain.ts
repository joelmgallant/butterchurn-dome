import type { SwarmAudio } from "../swarmMotion";
import type { PointSeeds } from "./seeds";
import { TIME_WRAP_SECONDS, bassPulse, glslFloat, type FormationPoint } from "./shared";

/** Well under real gravity, so an arc is slow enough to follow by eye. */
export const GRAVITY_M_S2 = 4;
/** The share of its loop, at the end, over which a point fades out: its jump back to the base is never seen. */
export const FADE_SHARE = 0.1;
/** The jet is a cone about 20 degrees wide round straight up: this is from its axis to its edge. */
export const CONE_HALF_ANGLE_RADIANS = (10 * Math.PI) / 180;
/** How high the lowest and highest points fly at average loudness. Bass scales both. */
export const MIN_PEAK_M = 0.4;
export const MAX_PEAK_M = 1.4;
/** The base of the jet: on the floor, far enough ahead that its top is in view without looking up. */
export const FOUNTAIN_DISTANCE_M = 2;
export const FOUNTAIN_POINT_DIAMETER_M = 0.02;

/** How long a point launched upwards at this speed takes to come back to the height it left. */
export function loopSecondsFor(verticalSpeed: number): number {
  return (2 * verticalSpeed) / GRAVITY_M_S2;
}

/** The upward launch speed whose flight lasts exactly this long. */
export function verticalSpeedFor(loopSeconds: number): number {
  return (GRAVITY_M_S2 * loopSeconds) / 2;
}

/** The nearest loop length that fits the time wrap a whole number of times. */
export function wrappableLoopSeconds(loopSeconds: number): number {
  return TIME_WRAP_SECONDS / Math.max(1, Math.round(TIME_WRAP_SECONDS / loopSeconds));
}

/** Seconds since the point was last launched. `phase` (0..1) staggers the points through the loop. */
export function fountainAge(clock: number, loopSeconds: number, phase: number): number {
  const loops = clock / loopSeconds + phase;
  return (loops - Math.floor(loops)) * loopSeconds;
}

/** How much of the point shows: all of it, then down to nothing over the last part of the loop. */
export function fountainFade(age: number, loopSeconds: number): number {
  return Math.min(1, Math.max(0, (loopSeconds - age) / (FADE_SHARE * loopSeconds)));
}

/**
 * How a point is launched, from its seeds. Directions are even over the cone (even in the
 * cosine of the tilt is even over the cap the cone cuts out), peak heights even between the two
 * limits and phases even over the loop, so the jet is a steady stream. A point's loop is its
 * own flight time, nudged to fit the clock's wrap; its upward speed is then taken from the
 * loop, so it lands exactly as the loop ends. The peak comes from `rise` and the bearing from
 * `turn`, the two seeds a point's colour follows, so the picture wraps round the jet.
 */
export function fountainLaunch(seeds: PointSeeds): { velocity: [number, number, number]; loopSeconds: number } {
  const cosineOfTilt = 1 - (1 - Math.cos(CONE_HALF_ANGLE_RADIANS)) * seeds.depth;
  const peak = MIN_PEAK_M + (MAX_PEAK_M - MIN_PEAK_M) * seeds.rise;
  const loopSeconds = wrappableLoopSeconds(loopSecondsFor(Math.sqrt(2 * GRAVITY_M_S2 * peak)));
  const upwardSpeed = verticalSpeedFor(loopSeconds);
  const outwardSpeed = (upwardSpeed * Math.sqrt(1 - cosineOfTilt * cosineOfTilt)) / cosineOfTilt;
  const angle = 2 * Math.PI * seeds.turn;
  return { velocity: [outwardSpeed * Math.cos(angle), upwardSpeed, outwardSpeed * Math.sin(angle)], loopSeconds };
}

/** The base of the jet, on the floor ahead of where the viewer was facing. */
export function fountainCentre(): [number, number, number] {
  return [0, 0, -FOUNTAIN_DISTANCE_M];
}

/**
 * A jet of points rising from the floor and falling back. A ballistic arc: velocity times age,
 * less the fall. Bass scales the whole arc about the base, which is the same as scaling the
 * launch speed and gravity together: the point flies higher and wider and still lands as its
 * loop ends, so a change in bass never makes it snap. The scale is the clamped pulse, so the
 * fountain stays under a ceiling.
 *
 * The reference FOUNTAIN_GLSL is written from: change the two together.
 */
export function fountainPosition(seeds: PointSeeds, clock: number, audio: SwarmAudio): FormationPoint {
  const { velocity, loopSeconds } = fountainLaunch(seeds);
  const age = fountainAge(clock, loopSeconds, seeds.phase);
  const scale = bassPulse(audio);
  // Rounding at the very end of the loop must not put a point under the floor.
  const height = Math.max(0, velocity[1] * age - 0.5 * GRAVITY_M_S2 * age * age);
  return {
    x: velocity[0] * age * scale,
    y: height * scale,
    z: velocity[2] * age * scale - FOUNTAIN_DISTANCE_M,
    brightness: fountainFade(age, loopSeconds),
  };
}

export function fountainPointDiameter(): number {
  return FOUNTAIN_POINT_DIAMETER_M;
}

export const FOUNTAIN_GLSL = /* glsl */ `
  vec4 fountainFormation(PointSeeds seeds, float clock) {
    const float GRAVITY_M_S2 = ${glslFloat(GRAVITY_M_S2)};
    float cosineOfTilt = 1.0 - ${glslFloat(1 - Math.cos(CONE_HALF_ANGLE_RADIANS))} * seeds.depth;
    float peak = mix(${glslFloat(MIN_PEAK_M)}, ${glslFloat(MAX_PEAK_M)}, seeds.rise);
    // floor(x + 0.5) is how the reference rounds.
    float wantedLoop = 2.0 * sqrt(2.0 * GRAVITY_M_S2 * peak) / GRAVITY_M_S2;
    float loopSeconds = TIME_WRAP_SECONDS / max(1.0, floor(TIME_WRAP_SECONDS / wantedLoop + 0.5));
    float upwardSpeed = GRAVITY_M_S2 * loopSeconds * 0.5;
    float outwardSpeed = upwardSpeed * sqrt(1.0 - cosineOfTilt * cosineOfTilt) / cosineOfTilt;
    float angle = FULL_TURN * seeds.turn;

    float age = fract(clock / loopSeconds + seeds.phase) * loopSeconds;
    float height = max(0.0, upwardSpeed * age - 0.5 * GRAVITY_M_S2 * age * age);
    vec3 fromBase = vec3(outwardSpeed * cos(angle) * age, height, outwardSpeed * sin(angle) * age) * bassPulse;
    float fade = clamp((loopSeconds - age) / (${glslFloat(FADE_SHARE)} * loopSeconds), 0.0, 1.0);
    return vec4(fromBase + vec3(0.0, 0.0, ${glslFloat(-FOUNTAIN_DISTANCE_M)}), fade);
  }
`;
