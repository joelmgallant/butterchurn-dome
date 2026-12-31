import * as THREE from "three";
import type { DepthView } from "./depthReader";
import type { Surface, Vector } from "./surfaces";

/**
 * A made-up room, standing in for the headset on the flat page (`fakeroom=1`), so landing and
 * hiding can be seen and checked without one. The room is centred on the origin, where the flat
 * page's camera stands, with a table in front of it; the depth picture is a pillar.
 */

const ROOM_WIDTH_M = 4;
const ROOM_DEPTH_M = 4;
const ROOM_HEIGHT_M = 2.5;
const TABLE_WIDTH_M = 1.2;
const TABLE_DEPTH_M = 0.6;
const TABLE_HEIGHT_M = 0.75;
/** How far in front of the origin (towards -z) the middle of the table is. */
const TABLE_AHEAD_M = 1;

const UP: Vector = [0, 1, 0];
const ALONG_X: Vector = [1, 0, 0];
const ALONG_Z: Vector = [0, 0, 1];

/** A wall standing on the floor, facing the way its normal points. */
function wall(centreX: number, centreZ: number, normal: Vector, across: Vector, width: number): Surface {
  return { centre: [centreX, ROOM_HEIGHT_M / 2, centreZ], normal, across, up: UP, halfAcross: width / 2, halfUp: ROOM_HEIGHT_M / 2 };
}

/** A level surface at a height, facing up or down. */
function level(centre: Vector, normal: Vector, width: number, depth: number): Surface {
  return { centre, normal, across: ALONG_X, up: ALONG_Z, halfAcross: width / 2, halfUp: depth / 2 };
}

/** The floor, four walls, the ceiling and one table, each facing into the room. */
export function fakeRoomSurfaces(): Surface[] {
  return [
    level([0, 0, 0], UP, ROOM_WIDTH_M, ROOM_DEPTH_M),
    level([0, ROOM_HEIGHT_M, 0], [0, -1, 0], ROOM_WIDTH_M, ROOM_DEPTH_M),
    wall(0, -ROOM_DEPTH_M / 2, [0, 0, 1], ALONG_X, ROOM_WIDTH_M),
    wall(0, ROOM_DEPTH_M / 2, [0, 0, -1], ALONG_X, ROOM_WIDTH_M),
    wall(-ROOM_WIDTH_M / 2, 0, [1, 0, 0], ALONG_Z, ROOM_DEPTH_M),
    wall(ROOM_WIDTH_M / 2, 0, [-1, 0, 0], ALONG_Z, ROOM_DEPTH_M),
    level([0, TABLE_HEIGHT_M, -TABLE_AHEAD_M], UP, TABLE_WIDTH_M, TABLE_DEPTH_M),
  ];
}

/**
 * The made-up depth picture: the far end of the range everywhere but a pillar, standing across
 * part of the view at one distance. It is fixed to the view, not to the room: wherever the
 * flat page looks, the pillar is ahead and to the right, hiding what is behind it.
 */
export const FAKE_PILLAR = Object.freeze({
  /** The pillar's sides, as shares of the way across the view. */
  left: 0.6,
  right: 0.8,
  /** How far away its face is: inside the fake room, with some of the swarm on each side of it. */
  distanceM: 0.8,
});
/** The distances the fake picture's depths of 0 and 1 stand for: the flat page's camera's. */
const FAKE_NEAR_M = 0.1;
const FAKE_FAR_M = 100;
/** One row is enough for a pillar that runs the height of the view; the lookup stretches it. */
const FAKE_DEPTH_COLUMNS = 100;
/**
 * The headset's depth picture has a layer per eye, the eyes side by side in the frame. The
 * fake one is laid out the same way, the left half of the flat page standing for one eye and
 * the right half for the other, so that the swarm's lookup picks its layer on the flat page
 * exactly as it must in the headset.
 */
export const FAKE_EYES = 2;

/** The depth-buffer value (0 at near, 1 at far) of a distance: what the shader's metresFromDepth() undoes. */
export function depthFromMetres(metres: number, near: number, far: number): number {
  return (1 - near / metres) / (1 - near / far);
}

/** One row of the fake depth picture for each eye, left to right, the left eye's first. */
export function fakeDepthRows(columns: number = FAKE_DEPTH_COLUMNS): Float32Array {
  const pillarDepth = depthFromMetres(FAKE_PILLAR.distanceM, FAKE_NEAR_M, FAKE_FAR_M);
  return Float32Array.from({ length: columns * FAKE_EYES }, (_unused, index) => {
    const eye = Math.floor(index / columns);
    // How far across the whole view this column of this eye's half is.
    const across = (eye + ((index % columns) + 0.5) / columns) / FAKE_EYES;
    return across >= FAKE_PILLAR.left && across < FAKE_PILLAR.right ? pillarDepth : 1;
  });
}

/**
 * The fake depth picture as the swarm's shader takes the headset's: an array texture with a
 * layer per eye. Whoever uses it sets the eye size to half the width and all the height of the
 * picture being drawn, which the fake room cannot know.
 */
export function createFakeDepth(): DepthView {
  const rows = fakeDepthRows();
  const texture = new THREE.DataArrayTexture(rows, rows.length / FAKE_EYES, 1, FAKE_EYES);
  texture.format = THREE.RedFormat;
  texture.type = THREE.FloatType;
  // Float textures are not filtered everywhere, and the pillar's sides are meant to be sharp.
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  return { texture, eyeWidth: 1, eyeHeight: 1, near: FAKE_NEAR_M, far: FAKE_FAR_M };
}
