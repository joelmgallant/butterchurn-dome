import type { SwarmAudio } from "../swarmMotion";
import { unitDirection, type PointSeeds } from "./seeds";
import { RESTING_EXTRAS, bassPulse, glslFloat, type FormationExtras, type FormationPoint } from "./shared";

/** The orb's radius at rest: an arm's length across, small enough to sit in a room. */
export const ORB_RADIUS_M = 0.5;
/**
 * How far the waveform at full deflection moves a point along its radius, as a share of the
 * radius. Music rarely comes near full deflection, so the shell stays thin and ripples.
 */
export const WAVE_REACH = 0.3;
/** The orb's centre: within reach but not in the viewer's face, at chest height. */
export const ORB_DISTANCE_M = 1.5;
export const ORB_HEIGHT_M = 1.2;
/** About the gap between neighbouring points at rest, so the shell reads as a surface of light. */
export const ORB_POINT_DIAMETER_M = 0.012;

/**
 * How far from the orb's centre a point sits. `wave` is the waveform at the point's latitude,
 * -1 to 1 with 0 at rest. The bass swell is the clamped pulse, so the orb can neither collapse
 * to a dot nor swell out to the viewer.
 */
export function orbRadius(wave: number, audio: SwarmAudio): number {
  return ORB_RADIUS_M * bassPulse(audio) * (1 + WAVE_REACH * wave);
}

/**
 * Where along the newest waveform a point reads its push: 0 at the top of the orb, 1 at the
 * bottom, even in latitude. Every point on one ring of latitude moves together, so the
 * waveform shows as ripples running round the orb.
 */
export function waveformCoordinate(directionHeight: number): number {
  return Math.acos(Math.min(1, Math.max(-1, directionHeight))) / Math.PI;
}

/** The middle of the orb: ahead of where the viewer was facing when the swarm was placed. */
export function orbCentre(): [number, number, number] {
  return [0, ORB_HEIGHT_M, -ORB_DISTANCE_M];
}

/**
 * A ball of points ahead of the viewer: the waveform ripples round it and bass swells it.
 * The reference ORB_GLSL is written from: change the two together.
 */
export function orbPosition(
  seeds: PointSeeds,
  _clock: number,
  audio: SwarmAudio,
  extras: FormationExtras = RESTING_EXTRAS,
): FormationPoint {
  const direction = unitDirection(seeds);
  const radius = orbRadius(extras.wave(waveformCoordinate(direction.y)), audio);
  const [centreX, centreY, centreZ] = orbCentre();
  return {
    x: centreX + direction.x * radius,
    y: centreY + direction.y * radius,
    z: centreZ + direction.z * radius,
    brightness: 1,
  };
}

export function orbPointDiameter(): number {
  return ORB_POINT_DIAMETER_M;
}

export const ORB_GLSL = /* glsl */ `
  vec4 orbFormation(PointSeeds seeds, float clock) {
    vec3 direction = unitDirection(seeds);
    float alongWaveform = acos(clamp(direction.y, -1.0, 1.0)) / HALF_TURN;
    float radius = ${glslFloat(ORB_RADIUS_M)} * bassPulse * (1.0 + ${glslFloat(WAVE_REACH)} * waveAt(alongWaveform));
    vec3 centre = vec3(0.0, ${glslFloat(ORB_HEIGHT_M)}, ${glslFloat(-ORB_DISTANCE_M)});
    return vec4(centre + direction * radius, 1.0);
  }
`;
