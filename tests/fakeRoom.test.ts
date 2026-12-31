import { describe, expect, it } from "vitest";
import { fakeRoomSurfaces } from "../src/web/room/fakeRoom";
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
