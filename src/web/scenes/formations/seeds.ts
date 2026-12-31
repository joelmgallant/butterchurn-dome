import { seededRandom } from "../seededRandom";

/**
 * What a point of the swarm is given once, when the swarm is made: eight random numbers, each
 * even over 0..1 (1 not included). Every formation is a function of these, so a point is the
 * same point in every formation and a shift can blend its two places.
 *
 * `rise` and `turn` are the point's direction (see unitDirection), which is also where it takes
 * its colour from, so formations use them for the part of their shape the picture should wrap
 * round. The rest are free for a formation to use as it likes.
 */
export interface PointSeeds {
  /** How far down from straight up the point's direction is, even in height: 0 is up, 1 is down. */
  rise: number;
  /** The point's bearing round the vertical axis, as a share of a turn. */
  turn: number;
  /** A distance, radius or tilt within the formation. */
  depth: number;
  /** Where in a formation's loop the point starts. */
  phase: number;
  /** Which band, lane or speed the point takes, where a formation has several. */
  lane: number;
  /** How early or late the point sets off in a shift. */
  stagger: number;
  /** The point's size: see swarmMotion.ts. */
  size: number;
  /** Where in its twinkle the point starts. */
  twinkle: number;
}

export interface SwarmSeedOptions {
  count: number;
  /** Mirrored copies of the frame around the horizon. Even, so the picture has no seam. */
  tilesAcross: number;
  /** Mirrored copies from straight up to straight down. */
  tilesDown: number;
  seed: number;
}

/** The seeds as the geometry's attributes take them. */
export interface SwarmSeeds {
  /** Three numbers per point: rise, turn, depth. three.js counts the points by this one. */
  places: Float32Array;
  /** Three numbers per point: phase, lane, stagger. */
  motions: Float32Array;
  /** Two numbers per point: size, twinkle. */
  looks: Float32Array;
  /** Two numbers per point, both within 0..1: where in the MilkDrop frame the point takes its colour. */
  frameCoordinates: Float32Array;
}

/** A triangle wave over the tiles: 0..1 and back, so neighbouring tiles meet on matching edges. */
function mirrored(tiled: number): number {
  return 1 - Math.abs(1 - (tiled % 2));
}

/**
 * Where in the frame a direction takes its colour: the dome's mirrored tiling over longitude
 * and latitude. Distance plays no part. The mirroring is done here, so the result is always
 * within the frame and the texture's clamped edges are never reached.
 */
export function mirroredFrameCoordinate(
  x: number,
  y: number,
  z: number,
  tilesAcross: number,
  tilesDown: number,
): { across: number; down: number } {
  const distance = Math.hypot(x, y, z);
  // Measured from straight ahead (-Z), so the wrap-round falls behind the viewer.
  const turnsAround = (Math.atan2(x, -z) + Math.PI) / (2 * Math.PI);
  const fromTopToBottom = Math.acos(Math.min(1, Math.max(-1, y / distance))) / Math.PI;
  return { across: mirrored(turnsAround * tilesAcross), down: mirrored(fromTopToBottom * tilesDown) };
}

/**
 * The point's direction: one unit long, and even over the sphere, because an even spread in
 * height and in bearing is exactly that. The shader's unitDirection() is the same; change the
 * two together.
 */
export function unitDirection(seeds: Pick<PointSeeds, "rise" | "turn">): { x: number; y: number; z: number } {
  const height = 1 - 2 * seeds.rise;
  const angle = 2 * Math.PI * seeds.turn;
  const ringRadius = Math.sqrt(Math.max(0, 1 - height * height));
  return { x: ringRadius * Math.cos(angle), y: height, z: ringRadius * Math.sin(angle) };
}

/**
 * Per-point seeds for the swarm, the same on every load and written once: the shader does the
 * rest. A point's spot in the frame is that of its direction and never changes, so a point
 * keeps its colour identity through every shift, and any formation that lays `rise` and `turn`
 * out across its shape shows the picture wrapped over it.
 */
export function createSwarmSeeds({ count, tilesAcross, tilesDown, seed }: SwarmSeedOptions): SwarmSeeds {
  const random = seededRandom(seed);
  const places = new Float32Array(count * 3);
  const motions = new Float32Array(count * 3);
  const looks = new Float32Array(count * 2);
  const frameCoordinates = new Float32Array(count * 2);
  for (let point = 0; point < count; point++) {
    const rise = random();
    const turn = random();
    places.set([rise, turn, random()], point * 3);
    motions.set([random(), random(), random()], point * 3);
    looks.set([random(), random()], point * 2);
    const direction = unitDirection({ rise, turn });
    const { across, down } = mirroredFrameCoordinate(direction.x, direction.y, direction.z, tilesAcross, tilesDown);
    frameCoordinates.set([across, down], point * 2);
  }
  return { places, motions, looks, frameCoordinates };
}

/** One point's seeds read back out of the arrays, for the reference functions and their tests. */
export function seedsOfPoint(seeds: SwarmSeeds, point: number): PointSeeds {
  return {
    rise: seeds.places[point * 3],
    turn: seeds.places[point * 3 + 1],
    depth: seeds.places[point * 3 + 2],
    phase: seeds.motions[point * 3],
    lane: seeds.motions[point * 3 + 1],
    stagger: seeds.motions[point * 3 + 2],
    size: seeds.looks[point * 2],
    twinkle: seeds.looks[point * 2 + 1],
  };
}
