import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { MAX_SURFACES, largestSurfaces, polygonBounds, surfaceFromPlane, type Surface } from "../src/web/room/surfaces";

type Vector = readonly [number, number, number];

/** A plane's pose as the headset gives it: a column-major 4x4. The plane's own normal is its y. */
function pose(position: Vector, rotation: THREE.Euler = new THREE.Euler()): number[] {
  return new THREE.Matrix4().compose(new THREE.Vector3(...position), new THREE.Quaternion().setFromEuler(rotation), new THREE.Vector3(1, 1, 1)).toArray();
}

/** A rectangle's corners in the plane's own space, centred on its origin. */
function rectangle(width: number, depth: number): { x: number; z: number }[] {
  return [
    { x: -width / 2, z: -depth / 2 },
    { x: width / 2, z: -depth / 2 },
    { x: width / 2, z: depth / 2 },
    { x: -width / 2, z: depth / 2 },
  ];
}

const dot = (one: Vector, other: Vector) => one[0] * other[0] + one[1] * other[1] + one[2] * other[2];
const HEAD: Vector = [0, 1.6, 0];

function expectVector(actual: Vector, expected: Vector) {
  actual.forEach((value, axis) => expect(value).toBeCloseTo(expected[axis]));
}

describe("polygonBounds", () => {
  it("bounds a rectangle by itself", () => {
    expect(polygonBounds(rectangle(4, 2))).toEqual({ centreX: 0, centreZ: 0, halfX: 2, halfZ: 1 });
  });

  it("bounds an irregular polygon by the rectangle round its furthest corners, wherever its origin is", () => {
    const polygon = [
      { x: 1, z: 0 },
      { x: 3, z: 0.5 },
      { x: 2.5, z: 2 },
      { x: 0, z: 1 },
      { x: 1, z: 0 },
    ];
    expect(polygonBounds(polygon)).toEqual({ centreX: 1.5, centreZ: 1, halfX: 1.5, halfZ: 1 });
  });

  it("is a rectangle of no size for a polygon with no corners", () => {
    expect(polygonBounds([])).toEqual({ centreX: 0, centreZ: 0, halfX: 0, halfZ: 0 });
  });
});

describe("surfaceFromPlane", () => {
  it("turns a floor's pose and polygon into a rectangle lying flat, facing up at the head", () => {
    const floor = surfaceFromPlane(pose([1, 0, -2]), rectangle(4, 3), HEAD);
    expectVector(floor.centre, [1, 0, -2]);
    expectVector(floor.normal, [0, 1, 0]);
    expectVector(floor.across, [1, 0, 0]);
    expectVector(floor.up, [0, 0, 1]);
    expect(floor.halfAcross).toBeCloseTo(2);
    expect(floor.halfUp).toBeCloseTo(1.5);
  });

  it("stands a wall's rectangle up where its pose puts it", () => {
    // Tipped a quarter turn about x: the plane's own normal (its y) now points along +z, into the room.
    const wall = surfaceFromPlane(pose([0, 1.25, -2], new THREE.Euler(Math.PI / 2, 0, 0)), rectangle(4, 2.5), HEAD);
    expectVector(wall.centre, [0, 1.25, -2]);
    expectVector(wall.normal, [0, 0, 1]);
    expectVector(wall.across, [1, 0, 0]);
    expectVector(wall.up, [0, -1, 0]);
    expect(wall.halfAcross).toBeCloseTo(2);
    expect(wall.halfUp).toBeCloseTo(1.25);
  });

  it("carries a table turned about the vertical, with its polygon off the plane's own origin", () => {
    const turned = new THREE.Euler(0, Math.PI / 2, 0);
    const offCentre = rectangle(1.2, 0.6).map((corner) => ({ x: corner.x + 1, z: corner.z }));
    const table = surfaceFromPlane(pose([0, 0.75, -1], turned), offCentre, HEAD);
    // A quarter turn about y carries the plane's own +x to world -z.
    expectVector(table.centre, [0, 0.75, -2]);
    expectVector(table.normal, [0, 1, 0]);
    expectVector(table.across, [0, 0, -1]);
    expect(table.halfAcross).toBeCloseTo(0.6);
    expect(table.halfUp).toBeCloseTo(0.3);
  });

  it("faces the head whichever way the plane's own normal points", () => {
    const upsideDown = new THREE.Euler(Math.PI, 0, 0);
    expectVector(surfaceFromPlane(pose([0, 0, 0], upsideDown), rectangle(4, 4), HEAD).normal, [0, 1, 0]);
    const ceiling = surfaceFromPlane(pose([0, 2.5, 0]), rectangle(4, 4), HEAD);
    expectVector(ceiling.normal, [0, -1, 0]);
    // The same wall, seen from the other side of it.
    const wallPose = pose([0, 1.25, -2], new THREE.Euler(Math.PI / 2, 0, 0));
    expectVector(surfaceFromPlane(wallPose, rectangle(4, 2.5), [0, 1.6, -5]).normal, [0, 0, -1]);
  });

  it("keeps its axes unit length and at right angles to each other and to the normal", () => {
    const skew = new THREE.Euler(0.4, 1.1, -0.7);
    const surface = surfaceFromPlane(pose([0.3, 1, -1.5], skew), rectangle(2, 1), HEAD);
    for (const axis of [surface.normal, surface.across, surface.up]) expect(dot(axis, axis)).toBeCloseTo(1);
    expect(dot(surface.normal, surface.across)).toBeCloseTo(0);
    expect(dot(surface.normal, surface.up)).toBeCloseTo(0);
    expect(dot(surface.across, surface.up)).toBeCloseTo(0);
  });
});

describe("largestSurfaces", () => {
  const sized = (halfAcross: number, halfUp: number): Surface => ({
    centre: [0, 0, 0],
    normal: [0, 1, 0],
    across: [1, 0, 0],
    up: [0, 0, 1],
    halfAcross,
    halfUp,
  });

  it("puts the largest area first", () => {
    const [table, floor, shelf] = [sized(0.6, 0.3), sized(2, 2), sized(3, 0.1)];
    expect(largestSurfaces([table, floor, shelf])).toEqual([floor, shelf, table]);
  });

  it("keeps sixteen at most, and fewer when told", () => {
    const many = Array.from({ length: 20 }, (_unused, index) => sized(index + 1, 1));
    const kept = largestSurfaces(many);
    expect(MAX_SURFACES).toBe(16);
    expect(kept).toHaveLength(16);
    expect(kept[0].halfAcross).toBe(20);
    expect(kept[15].halfAcross).toBe(5);
    expect(largestSurfaces(many, 2).map((surface) => surface.halfAcross)).toEqual([20, 19]);
  });

  it("leaves the list it was given as it was", () => {
    const given = [sized(1, 1), sized(2, 2)];
    largestSurfaces(given);
    expect(given.map((surface) => surface.halfAcross)).toEqual([1, 2]);
  });
});
