import type { Surface, Vector } from "./surfaces";

/**
 * A made-up room, standing in for the headset on the flat page (`fakeroom=1`), so landing can
 * be seen and checked without one. The room is centred on the origin, where the flat page's
 * camera stands, with a table in front of it.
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
