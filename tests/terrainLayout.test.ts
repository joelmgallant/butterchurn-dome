import { describe, expect, it } from "vitest";
import {
  RIM_RADIUS_M,
  TERRAIN_RINGS,
  TERRAIN_SPOKES,
  buildTerrainDisc,
  mirroredSample,
  ringRadius,
  rowSpacing,
} from "../src/web/scenes/terrainLayout";
import { OLDEST_ROW_V, WAVEFORM_ROWS, WAVEFORM_SAMPLES } from "../src/web/waveformRing";

describe("ringRadius", () => {
  it("starts under the viewer and ends at the rim", () => {
    expect(ringRadius(0)).toBe(0);
    expect(ringRadius(1)).toBeCloseTo(RIM_RADIUS_M, 6);
  });

  it("spaces rings further apart the further out they are", () => {
    const steps = [0.25, 0.5, 0.75, 1].map((fraction) => ringRadius(fraction) - ringRadius(fraction - 0.25));
    expect(steps[0]).toBeGreaterThan(0);
    expect(steps[1]).toBeGreaterThan(steps[0]);
    expect(steps[2]).toBeGreaterThan(steps[1]);
    expect(steps[3]).toBeGreaterThan(steps[2]);
  });
});

describe("rowSpacing", () => {
  it("is the distance from one history row to the next", () => {
    const oneRow = 1 / (WAVEFORM_ROWS - 1);
    for (const fraction of [0.1, 0.4, 0.8]) {
      const measured = ringRadius(fraction + oneRow / 2) - ringRadius(fraction - oneRow / 2);
      expect(rowSpacing(fraction)).toBeCloseTo(measured, 3);
    }
  });

  it("is never zero, so ridges near the viewer still have a width", () => {
    expect(rowSpacing(0)).toBeGreaterThan(0.05);
  });
});

describe("the mesh density", () => {
  it("puts one ring on every history row and one spoke on every sample, there and back", () => {
    expect(TERRAIN_RINGS).toBe(WAVEFORM_ROWS - 1);
    expect(TERRAIN_SPOKES).toBe(2 * (WAVEFORM_SAMPLES - 1));
    const sampleIndex = (spoke: number) => mirroredSample(spoke / TERRAIN_SPOKES) * WAVEFORM_SAMPLES - 0.5;
    expect(sampleIndex(1)).toBeCloseTo(1, 6);
    expect(sampleIndex(127)).toBeCloseTo(127, 6);
    expect(sampleIndex(128)).toBeCloseTo(126, 6);
    expect(sampleIndex(253)).toBeCloseTo(1, 6);
  });
});

describe("mirroredSample", () => {
  const firstCentre = 0.5 / WAVEFORM_SAMPLES;
  const lastCentre = 1 - firstCentre;

  it("reads the row forwards over the first half turn and backwards over the second", () => {
    expect(mirroredSample(0)).toBeCloseTo(firstCentre, 10);
    expect(mirroredSample(0.25)).toBeCloseTo(0.5, 10);
    expect(mirroredSample(0.5)).toBeCloseTo(lastCentre, 10);
    expect(mirroredSample(0.75)).toBeCloseTo(0.5, 10);
  });

  it("meets itself where the angle wraps", () => {
    expect(mirroredSample(1)).toBeCloseTo(mirroredSample(0), 10);
    expect(mirroredSample(0.999)).toBeCloseTo(mirroredSample(0.001), 10);
  });

  it("never leaves the centres of the first and last samples", () => {
    for (let step = 0; step <= 100; step++) {
      expect(mirroredSample(step / 100)).toBeGreaterThanOrEqual(firstCentre - 1e-12);
      expect(mirroredSample(step / 100)).toBeLessThanOrEqual(lastCentre + 1e-12);
    }
  });
});

describe("buildTerrainDisc", () => {
  const spokes = 8;
  const rings = 4;
  const disc = buildTerrainDisc(spokes, rings);
  const vertexCount = (rings + 1) * spokes;
  const radiusOf = (vertex: number) => Math.hypot(disc.positions[vertex * 3], disc.positions[vertex * 3 + 2]);

  it("has one vertex per spoke on every ring, with no duplicated seam", () => {
    expect(disc.positions).toHaveLength(vertexCount * 3);
    expect(disc.history).toHaveLength(vertexCount * 2);
    expect(disc.rowSpacings).toHaveLength(vertexCount);
  });

  it("is flat, closed at the centre and reaches the outer radius", () => {
    for (let vertex = 0; vertex < vertexCount; vertex++) expect(disc.positions[vertex * 3 + 1]).toBe(0);
    for (let vertex = 0; vertex < spokes; vertex++) expect(radiusOf(vertex)).toBe(0);
    for (let vertex = rings * spokes; vertex < vertexCount; vertex++) expect(radiusOf(vertex)).toBeCloseTo(ringRadius(1), 4);
  });

  it("puts the first spoke straight ahead, down -Z", () => {
    const firstOnOuterRing = rings * spokes;
    expect(disc.positions[firstOnOuterRing * 3]).toBeCloseTo(0, 5);
    expect(disc.positions[firstOnOuterRing * 3 + 2]).toBeCloseTo(-ringRadius(1), 4);
  });

  it("ages the history from the newest row at the centre to the oldest at the rim", () => {
    for (let ring = 0; ring <= rings; ring++) {
      for (let spoke = 0; spoke < spokes; spoke++) {
        const vertex = ring * spokes + spoke;
        expect(disc.history[vertex * 2]).toBeCloseTo(mirroredSample(spoke / spokes), 6);
        expect(disc.history[vertex * 2 + 1]).toBeCloseTo((ring / rings) * OLDEST_ROW_V, 6);
      }
    }
  });

  it("gives every vertex the row spacing of its ring", () => {
    for (let ring = 0; ring <= rings; ring++) {
      for (let spoke = 0; spoke < spokes; spoke++) {
        expect(disc.rowSpacings[ring * spokes + spoke]).toBeCloseTo(rowSpacing(ring / rings), 6);
      }
    }
  });

  it("joins every ring to the next with two triangles per spoke, wrapping round", () => {
    expect(disc.indices).toHaveLength(rings * spokes * 6);
    expect(Math.max(...disc.indices)).toBe(vertexCount - 1);
    const lastSpokeTriangles = [...disc.indices.slice((spokes - 1) * 6, spokes * 6)];
    expect(lastSpokeTriangles).toContain(0);
    expect(lastSpokeTriangles).toContain(spokes);
  });
});
