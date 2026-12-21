import { seededRandom } from "./seededRandom";

export type Vector = readonly [number, number, number];

/** About 40 per the design; a named count so headset tuning can lower it. */
export const SHARD_COUNT = 40;
export const SHARD_SEED = 20261221;

/** No part of any panel ever comes closer to the viewer than this. */
export const NEAR_ZONE_METRES = 1.5;
/** No part of any panel is ever farther from the anchor than this. */
export const OUTER_RADIUS_METRES = 10;
/**
 * The furthest a panel's centre drifts from its resting place, and the most one audio band can
 * tilt it. The vertex shader in shards.ts gets its drift and tilt only from the per-panel values
 * generated here, which never exceed these, so the near zone holds for everything it can draw.
 */
export const MAX_DRIFT_METRES = 0.3;
export const MAX_TILT_RADIANS = 0.26;
/** How far a resting panel may be turned away from the viewer: enough to read as an angle, not an edge. */
export const MAX_FACING_ANGLE_RADIANS = (28 * Math.PI) / 180;

const NEAREST_CENTRE_METRES = 3;
const FARTHEST_CENTRE_METRES = 7;
// Panel size as a share of its distance, so far panels fill as much of the view as near ones.
const SMALLEST_SIZE_PER_METRE = 0.3;
const LARGEST_SIZE_PER_METRE = 0.5;
const NARROWEST_ASPECT = 0.6;
const WIDEST_ASPECT = 1.7;
const DIRECTION_JITTER = 0.12;
const MAX_ROLL_RADIANS = 0.4;
const PLACEMENT_TRIES = 200;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

export interface ShardPanel {
  /** Resting centre, relative to the anchor (the viewer's head when the scene was swapped in). */
  centre: Vector;
  width: number;
  height: number;
  /** Unit axes of the resting panel; the picture faces along normal, roughly at the viewer. */
  right: Vector;
  up: Vector;
  normal: Vector;
  /** The panel's own part of the frame in texture space: left, bottom, width, height. */
  region: readonly [number, number, number, number];
  /** The centre moves round an ellipse: this far along one axis and, a quarter turn later, across. */
  driftAlong: Vector;
  driftAcross: Vector;
  /** Radians per second, and where on the ellipse the panel starts. */
  driftRate: number;
  driftPhase: number;
  /** Tilt in radians about the panel's right axis at full mid drive, and about its up axis at full treble. */
  midTilt: number;
  trebleTilt: number;
}

interface Placement {
  centre: Vector;
  width: number;
  height: number;
}

const scale = (vector: Vector, factor: number): Vector => [vector[0] * factor, vector[1] * factor, vector[2] * factor];
const add = (first: Vector, second: Vector): Vector => [first[0] + second[0], first[1] + second[1], first[2] + second[2]];
const length = (vector: Vector): number => Math.hypot(vector[0], vector[1], vector[2]);
const normalize = (vector: Vector): Vector => scale(vector, 1 / length(vector));
const cross = (first: Vector, second: Vector): Vector => [
  first[1] * second[2] - first[2] * second[1],
  first[2] * second[0] - first[0] * second[2],
  first[0] * second[1] - first[1] * second[0],
];
const between = (low: number, high: number, share: number): number => low + (high - low) * share;

/** Half the diagonal: the radius of the sphere a panel stays inside however it is turned. */
export function shardHalfDiagonal(panel: { width: number; height: number }): number {
  return Math.hypot(panel.width, panel.height) / 2;
}

function randomUnitVector(random: () => number): Vector {
  const height = random() * 2 - 1;
  const turn = random() * 2 * Math.PI;
  const ring = Math.sqrt(1 - height * height);
  return [ring * Math.cos(turn), height, ring * Math.sin(turn)];
}

/** Two unit vectors at right angles to the given one and to each other. */
function perpendiculars(axis: Vector): [Vector, Vector] {
  const reference: Vector = Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const first = normalize(cross(reference, axis));
  return [first, cross(axis, first)];
}

/** Turns `from` towards `towards` (both unit, at right angles) by the angle. */
const swing = (from: Vector, towards: Vector, angle: number): Vector =>
  add(scale(from, Math.cos(angle)), scale(towards, Math.sin(angle)));

/**
 * Directions come from an evenly spread spiral over the whole sphere, nudged at random: purely
 * random directions leave empty patches of sky, and an empty direction is a defect here.
 */
function candidatePlacement(index: number, count: number, random: () => number): Placement {
  const height = 1 - (2 * (index + 0.5)) / count;
  const ring = Math.sqrt(1 - height * height);
  const turn = index * GOLDEN_ANGLE;
  const even: Vector = [ring * Math.cos(turn), height, ring * Math.sin(turn)];
  const direction = normalize(add(even, scale(randomUnitVector(random), DIRECTION_JITTER * random())));
  const distance = between(NEAREST_CENTRE_METRES, FARTHEST_CENTRE_METRES, random());
  const size = distance * between(SMALLEST_SIZE_PER_METRE, LARGEST_SIZE_PER_METRE, random());
  const aspect = between(NARROWEST_ASPECT, WIDEST_ASPECT, random());
  return { centre: scale(direction, distance), width: size * Math.sqrt(aspect), height: size / Math.sqrt(aspect) };
}

/** The gap between a candidate's surrounding sphere and the nearest one already placed. */
function clearance(candidate: Placement, placed: readonly Placement[]): number {
  return placed.reduce((smallest, other) => {
    const gap = length(add(candidate.centre, scale(other.centre, -1))) - shardHalfDiagonal(candidate) - shardHalfDiagonal(other);
    return Math.min(smallest, gap);
  }, Number.POSITIVE_INFINITY);
}

/**
 * The first candidate that touches no earlier panel. The tries are bounded so this always
 * returns: when none is clear (far more panels than fit) the least crowded candidate is used.
 */
function placePanel(index: number, count: number, random: () => number, placed: readonly Placement[]): Placement {
  let best = candidatePlacement(index, count, random);
  let bestClearance = clearance(best, placed);
  for (let attempt = 1; attempt < PLACEMENT_TRIES && bestClearance <= 0; attempt++) {
    const candidate = candidatePlacement(index, count, random);
    const candidateClearance = clearance(candidate, placed);
    if (candidateClearance > bestClearance) [best, bestClearance] = [candidate, candidateClearance];
  }
  return best;
}

/** A square frame is assumed, so a region with the panel's shape shows the picture unstretched. */
function frameRegion(aspect: number, random: () => number): ShardPanel["region"] {
  const longSide = between(0.3, 0.6, random());
  const across = aspect >= 1 ? longSide : longSide * aspect;
  const down = aspect >= 1 ? longSide / aspect : longSide;
  return [random() * (1 - across), random() * (1 - down), across, down];
}

function finishPanel(placement: Placement, random: () => number): ShardPanel {
  const towardsViewer = normalize(scale(placement.centre, -1));
  const [sideways, upwards] = perpendiculars(towardsViewer);
  const leanDirection = swing(sideways, upwards, random() * 2 * Math.PI);
  const normal = swing(towardsViewer, leanDirection, between(0.3, 1, random()) * MAX_FACING_ANGLE_RADIANS);
  const [levelRight, levelUp] = perpendiculars(normal);
  const right = swing(levelRight, levelUp, between(-MAX_ROLL_RADIANS, MAX_ROLL_RADIANS, random()));
  const driftDirection = randomUnitVector(random);
  const [acrossDrift, otherAcrossDrift] = perpendiculars(driftDirection);
  const driftReach = between(0.4, 1, random()) * MAX_DRIFT_METRES;
  const acrossDirection = swing(acrossDrift, otherAcrossDrift, random() * 2 * Math.PI);
  const eitherWay = (): number => (random() < 0.5 ? -1 : 1);
  return {
    ...placement,
    right,
    up: cross(normal, right),
    normal,
    region: frameRegion(placement.width / placement.height, random),
    driftAlong: scale(driftDirection, driftReach),
    driftAcross: scale(acrossDirection, driftReach * between(0.3, 0.7, random())),
    // One trip round the ellipse takes 14 to 30 seconds: slow enough to be calm in a headset.
    driftRate: (2 * Math.PI) / between(14, 30, random()),
    driftPhase: random() * 2 * Math.PI,
    midTilt: eitherWay() * between(0.5, 1, random()) * MAX_TILT_RADIANS,
    trebleTilt: eitherWay() * between(0.5, 1, random()) * MAX_TILT_RADIANS,
  };
}

/** The panels of the floating-shards scene: the same list every time for the same count and seed. */
export function generateShardLayout(count: number, seed: number): ShardPanel[] {
  const random = seededRandom(seed);
  const placements: Placement[] = [];
  for (let index = 0; index < count; index++) placements.push(placePanel(index, count, random, placements));
  return placements.map((placement) => finishPanel(placement, random));
}
