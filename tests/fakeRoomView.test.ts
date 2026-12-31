import { describe, expect, it } from "vitest";
import { fakeRoomSurfaces } from "../src/web/room/fakeRoom";
import { createFakeRoomOutline } from "../src/web/room/fakeRoomView";

describe("createFakeRoomOutline", () => {
  const surfaces = fakeRoomSurfaces();
  const outline = createFakeRoomOutline(surfaces);
  const corners = outline.geometry.getAttribute("position");

  it("draws each surface's rectangle as four edges", () => {
    expect(corners.count).toBe(surfaces.length * 8);
  });

  it("puts the table's edges at the table's corners", () => {
    const tableCorners = Array.from({ length: 8 }, (_unused, index) => {
      const at = 6 * 8 + index;
      return [corners.getX(at), corners.getY(at), corners.getZ(at)];
    });
    for (const [x, y, z] of tableCorners) {
      expect(Math.abs(x)).toBeCloseTo(0.6);
      expect(y).toBeCloseTo(0.75);
      expect(Math.abs(z + 1)).toBeCloseTo(0.3);
    }
    // Each edge starts where the one before it ended, and the last ends where the first began.
    for (let edge = 0; edge < 4; edge++) expect(tableCorners[edge * 2 + 1]).toEqual(tableCorners[((edge + 1) % 4) * 2]);
  });

  it("is drawn dimly, under everything else, and is never culled away", () => {
    expect(outline.renderOrder).toBeLessThan(0);
    expect(outline.frustumCulled).toBe(false);
  });
});
