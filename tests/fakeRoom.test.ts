import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { FAKE_EYES, FAKE_PILLAR, createFakeDepth, depthFromMetres, fakeDepthRows, fakeRoomSurfaces } from "../src/web/room/fakeRoom";
import { metresFromDepth } from "../src/web/scenes/swarmHiding";
import { MAX_SURFACES } from "../src/web/room/surfaces";

type Vector = readonly [number, number, number];
const dot = (one: Vector, other: Vector) => one[0] * other[0] + one[1] * other[1] + one[2] * other[2];
const from = (start: Vector, end: Vector): Vector => [end[0] - start[0], end[1] - start[1], end[2] - start[2]];

describe("fakeRoomSurfaces", () => {
  const surfaces = fakeRoomSurfaces();
  const headHeightCentre: Vector = [0, 1.6, 0];

  it("is a floor, four walls, a ceiling and one table", () => {
    expect(surfaces).toHaveLength(7);
    expect(surfaces.length).toBeLessThanOrEqual(MAX_SURFACES);
  });

  it("faces every surface towards the room's centre at head height", () => {
    for (const surface of surfaces) expect(dot(surface.normal, from(surface.centre, headHeightCentre))).toBeGreaterThan(0);
  });

  it("is a room 4 m by 4 m by 2.5 m, centred on the origin", () => {
    const room = surfaces.slice(0, 6);
    const reach = (axis: number) => room.map((surface) => surface.centre[axis]);
    expect(Math.min(...reach(0))).toBeCloseTo(-2);
    expect(Math.max(...reach(0))).toBeCloseTo(2);
    expect(Math.min(...reach(1))).toBeCloseTo(0);
    expect(Math.max(...reach(1))).toBeCloseTo(2.5);
    expect(Math.min(...reach(2))).toBeCloseTo(-2);
    expect(Math.max(...reach(2))).toBeCloseTo(2);
    const areas = room.map((surface) => 4 * surface.halfAcross * surface.halfUp).sort((one, other) => one - other);
    // Four walls of 4 m by 2.5 m, then the floor and the ceiling at 4 m by 4 m.
    [10, 10, 10, 10, 16, 16].forEach((area, index) => expect(areas[index]).toBeCloseTo(area));
  });

  it("has a table top 1.2 m by 0.6 m, 0.75 m high, 1 m in front of the origin, facing up", () => {
    const table = surfaces[6];
    expect(table.centre).toEqual([0, 0.75, -1]);
    expect(table.normal).toEqual([0, 1, 0]);
    expect(table.halfAcross).toBeCloseTo(0.6);
    expect(table.halfUp).toBeCloseTo(0.3);
    // Its long side runs across the viewer's view.
    expect(Math.abs(table.across[0])).toBeCloseTo(1);
  });

  it("keeps every surface's axes unit length and at right angles", () => {
    for (const { normal, across, up } of surfaces) {
      for (const axis of [normal, across, up]) expect(dot(axis, axis)).toBeCloseTo(1);
      expect(dot(normal, across)).toBeCloseTo(0);
      expect(dot(normal, up)).toBeCloseTo(0);
      expect(dot(across, up)).toBeCloseTo(0);
    }
  });
});

describe("depthFromMetres", () => {
  it("is 0 at the near distance and 1 at the far", () => {
    expect(depthFromMetres(0.1, 0.1, 100)).toBeCloseTo(0);
    expect(depthFromMetres(100, 0.1, 100)).toBeCloseTo(1);
  });

  it("is what the swarm's shader turns back into the same distance", () => {
    for (const metres of [0.3, 1, 2.5, 40]) {
      expect(metresFromDepth(depthFromMetres(metres, 0.1, 100), 0.1, 100)).toBeCloseTo(metres, 5);
      expect(metresFromDepth(depthFromMetres(metres, 0.1, Infinity), 0.1, Infinity)).toBeCloseTo(metres, 5);
    }
  });
});

describe("the fake depth picture", () => {
  const depth = createFakeDepth();
  const metresOf = (value: number) => metresFromDepth(value, depth.near, depth.far);

  it("has a layer for each of two eyes, side by side across the view as the headset's are", () => {
    expect(FAKE_EYES).toBe(2);
    expect(fakeDepthRows(10)).toHaveLength(20);
  });

  it("is a pillar across part of the view, to the right of the middle, and far away everywhere else", () => {
    // Five columns an eye: ten across the whole view, each a tenth of it.
    const acrossTheView = Array.from(fakeDepthRows(5), metresOf);
    expect(FAKE_PILLAR).toMatchObject({ left: 0.6, right: 0.8 });
    acrossTheView.forEach((distance, tenth) => {
      if (tenth === 6 || tenth === 7) expect(distance).toBeCloseTo(FAKE_PILLAR.distanceM, 4);
      else expect(distance).toBeCloseTo(depth.far, 1);
    });
  });

  it("puts the pillar in the right eye's layer alone, so a lookup that picked the wrong layer would miss it", () => {
    const rows = Array.from(fakeDepthRows(10), metresOf);
    const [leftEye, rightEye] = [rows.slice(0, 10), rows.slice(10)];
    expect(leftEye.every((distance) => distance > 50)).toBe(true);
    expect(rightEye.filter((distance) => distance < 50)).toHaveLength(4);
    // 60% to 80% of the whole view is 20% to 60% of the right eye's half of it.
    expect(rightEye.map((distance) => distance < 50)).toEqual([false, false, true, true, true, true, false, false, false, false]);
  });

  it("stands the pillar inside the fake room, nearer than the wall ahead", () => {
    expect(FAKE_PILLAR.distanceM).toBeGreaterThan(depth.near);
    expect(FAKE_PILLAR.distanceM).toBeLessThan(2);
  });

  it("is an array texture of plain numbers, as the headset's depth picture is, read without smoothing", () => {
    const texture = depth.texture as THREE.DataArrayTexture;
    expect(texture.isDataArrayTexture).toBe(true);
    expect(texture.format).toBe(THREE.RedFormat);
    expect(texture.type).toBe(THREE.FloatType);
    expect(texture.magFilter).toBe(THREE.NearestFilter);
    expect(texture.minFilter).toBe(THREE.NearestFilter);
    expect(texture.image.depth).toBe(FAKE_EYES);
    expect(texture.image.width * FAKE_EYES).toBe(fakeDepthRows().length);
    expect(texture.image.data).toEqual(fakeDepthRows());
  });
});
