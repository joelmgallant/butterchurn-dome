import { pulseScale } from "./particlePulse";

/** The orb's radius at rest: an arm's length across, small enough to sit in a room. */
export const ORB_RADIUS_M = 0.5;
/**
 * How far the waveform at full deflection moves a point along its radius, as a share of the
 * radius. Music rarely comes near full deflection, so the shell stays thin and ripples.
 */
export const WAVE_REACH = 0.3;

/**
 * How far from the orb's centre a point sits: the reference the vertex shader in orb.ts is
 * written from. `wave` is the waveform at the point's latitude, -1 to 1 with 0 at rest. The
 * bass swell is the particle cloud's pulse, which is clamped at both ends, so the orb can
 * neither collapse to a dot nor swell out to the viewer.
 */
export function orbRadius(wave: number, smoothedBass: number): number {
  return ORB_RADIUS_M * pulseScale(smoothedBass) * (1 + WAVE_REACH * wave);
}

/**
 * Where along the newest waveform a point reads its push: 0 at the top of the orb, 1 at the
 * bottom, even in latitude. Every point on one ring of latitude moves together, so the
 * waveform shows as ripples running round the orb.
 */
export function waveformCoordinate(directionHeight: number): number {
  return Math.acos(Math.min(1, Math.max(-1, directionHeight))) / Math.PI;
}
