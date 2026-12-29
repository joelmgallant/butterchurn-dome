import { seededRandom } from "./seededRandom";
import { BOB_REACH_M, INNER_RADIUS_M, OUTER_RADIUS_M, THICKNESS_M, turnsPerWrapFor } from "./vortexMotion";

/** Mirrored copies of the frame round the disc. Even, so the picture meets itself with no seam. */
const TILES_AROUND = 4;

export interface VortexLayout {
  /** Three numbers per point: radius in metres, resting height in metres, starting share of a turn. */
  places: Float32Array;
  /** Two numbers per point: whole turns per wrap of the clock, and the bob's starting phase (0..1). */
  orbits: Float32Array;
  /** Two numbers per point, both within 0..1: where in the MilkDrop frame the point takes its colour. */
  frameCoordinates: Float32Array;
}

/**
 * Per-point orbits for the vortex, the same on every load and written once: the shader does
 * the rest from the clock. Radii are even between the two limits, not even by area: that puts
 * as many points near the viewer as far, and the near ones are what give the parallax. Resting
 * heights leave room for the bob, so no point leaves the disc. A point's colour comes from the
 * frame wrapped round the disc at its starting bearing, with radius running up the frame, so
 * the picture turns with the points and shears as the inner ones pull ahead.
 */
export function createVortexLayout({ count, seed }: { count: number; seed: number }): VortexLayout {
  const random = seededRandom(seed);
  const places = new Float32Array(count * 3);
  const orbits = new Float32Array(count * 2);
  const frameCoordinates = new Float32Array(count * 2);
  const highestRest = THICKNESS_M / 2 - BOB_REACH_M;
  for (let point = 0; point < count; point++) {
    const radiusShare = random();
    const startTurn = random();
    const radius = INNER_RADIUS_M + (OUTER_RADIUS_M - INNER_RADIUS_M) * radiusShare;
    places[point * 3] = radius;
    places[point * 3 + 1] = highestRest * (2 * random() - 1);
    places[point * 3 + 2] = startTurn;
    orbits[point * 2] = turnsPerWrapFor(radius);
    orbits[point * 2 + 1] = random();
    // A triangle wave over the tiles: 0..1 and back, so neighbouring tiles meet on matching edges.
    frameCoordinates[point * 2] = 1 - Math.abs(1 - ((startTurn * TILES_AROUND) % 2));
    frameCoordinates[point * 2 + 1] = radiusShare;
  }
  return { places, orbits, frameCoordinates };
}
