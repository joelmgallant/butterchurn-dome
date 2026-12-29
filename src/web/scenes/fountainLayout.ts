import { GRAVITY_M_S2, loopSecondsFor, verticalSpeedFor, wrappableLoopSeconds } from "./fountainMotion";
import { seededRandom } from "./seededRandom";

/** The jet is a cone about 20 degrees wide round straight up: this is from its axis to its edge. */
export const CONE_HALF_ANGLE_RADIANS = (10 * Math.PI) / 180;
/** How high the lowest and highest points fly at average loudness. Bass scales both. */
export const MIN_PEAK_M = 0.4;
export const MAX_PEAK_M = 1.4;
/** Mirrored copies of the frame round the jet. Even, so the picture meets itself with no seam. */
const TILES_AROUND = 4;

export interface FountainLayout {
  /** Three numbers per point: its launch velocity in metres a second, y up. */
  velocities: Float32Array;
  /** Two numbers per point: its loop length in seconds, and its phase (0..1) within the loop. */
  timings: Float32Array;
  /** Two numbers per point, both within 0..1: where in the MilkDrop frame the point takes its colour. */
  frameCoordinates: Float32Array;
}

/**
 * Per-point launch values for the fountain, the same on every load and written once: the
 * shader does the rest from the clock. Directions are even over the cone, peak heights even
 * between the two limits, and phases even over the loop, so the jet is a steady stream.
 *
 * A point's loop is its own flight time, nudged to fit the shader's time wrap (see
 * fountainMotion.ts); its upward speed is then taken from the loop, so it lands exactly as
 * the loop ends. Its colour comes from the frame wrapped round the jet, with the height it
 * reaches running up the frame.
 */
export function createFountainLayout({ count, seed }: { count: number; seed: number }): FountainLayout {
  const random = seededRandom(seed);
  const velocities = new Float32Array(count * 3);
  const timings = new Float32Array(count * 2);
  const frameCoordinates = new Float32Array(count * 2);
  const cosineAtEdge = Math.cos(CONE_HALF_ANGLE_RADIANS);
  for (let point = 0; point < count; point++) {
    // Even in the cosine of the tilt is even over the cap of the sphere the cone cuts out.
    const cosineOfTilt = 1 - (1 - cosineAtEdge) * random();
    const turnsAround = random();
    const peakShare = random();
    const phase = random();

    const peak = MIN_PEAK_M + (MAX_PEAK_M - MIN_PEAK_M) * peakShare;
    const loopSeconds = wrappableLoopSeconds(loopSecondsFor(Math.sqrt(2 * GRAVITY_M_S2 * peak)));
    const upwardSpeed = verticalSpeedFor(loopSeconds);
    const outwardSpeed = (upwardSpeed * Math.sqrt(1 - cosineOfTilt * cosineOfTilt)) / cosineOfTilt;
    const angle = 2 * Math.PI * turnsAround;

    velocities[point * 3] = outwardSpeed * Math.cos(angle);
    velocities[point * 3 + 1] = upwardSpeed;
    velocities[point * 3 + 2] = outwardSpeed * Math.sin(angle);
    timings[point * 2] = loopSeconds;
    timings[point * 2 + 1] = phase;
    // A triangle wave over the tiles: 0..1 and back, so neighbouring tiles meet on matching edges.
    frameCoordinates[point * 2] = 1 - Math.abs(1 - ((turnsAround * TILES_AROUND) % 2));
    frameCoordinates[point * 2 + 1] = peakShare;
  }
  return { velocities, timings, frameCoordinates };
}
