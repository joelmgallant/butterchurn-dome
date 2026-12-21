import { describe, expect, it } from "vitest";
import { createParticleLayout, mirroredTextureCoordinate, type ParticleLayoutOptions } from "../src/web/scenes/particleLayout";

const OPTIONS: ParticleLayoutOptions = {
  count: 8000,
  innerRadius: 1.5,
  outerRadius: 6,
  tilesAcross: 4,
  tilesDown: 2,
  seed: 11,
};
// Positions are stored as 32-bit floats, so a point on the shell's edge can round just past it.
const FLOAT_SLACK = 1e-4;

function distances(positions: Float32Array): number[] {
  return Array.from({ length: positions.length / 3 }, (_unused, point) =>
    Math.hypot(positions[point * 3], positions[point * 3 + 1], positions[point * 3 + 2]),
  );
}

describe("createParticleLayout", () => {
  it("gives three position numbers and two texture coordinates per point", () => {
    const layout = createParticleLayout(OPTIONS);
    expect(layout.positions).toBeInstanceOf(Float32Array);
    expect(layout.textureCoordinates).toBeInstanceOf(Float32Array);
    expect(layout.positions.length).toBe(OPTIONS.count * 3);
    expect(layout.textureCoordinates.length).toBe(OPTIONS.count * 2);
  });

  it("gives identical arrays for the same seed", () => {
    const first = createParticleLayout(OPTIONS);
    const second = createParticleLayout(OPTIONS);
    expect(first.positions).toEqual(second.positions);
    expect(first.textureCoordinates).toEqual(second.textureCoordinates);
  });

  it("gives a different layout for another seed", () => {
    const first = createParticleLayout(OPTIONS);
    const other = createParticleLayout({ ...OPTIONS, seed: OPTIONS.seed + 1 });
    expect(first.positions).not.toEqual(other.positions);
  });

  it("keeps every point inside the shell, and out of the viewer's face", () => {
    const fromCentre = distances(createParticleLayout(OPTIONS).positions);
    expect(Math.min(...fromCentre)).toBeGreaterThanOrEqual(OPTIONS.innerRadius - FLOAT_SLACK);
    expect(Math.max(...fromCentre)).toBeLessThanOrEqual(OPTIONS.outerRadius + FLOAT_SLACK);
  });

  it("uses the whole depth of the shell", () => {
    const fromCentre = distances(createParticleLayout(OPTIONS).positions);
    const depth = OPTIONS.outerRadius - OPTIONS.innerRadius;
    const nearThird = fromCentre.filter((distance) => distance < OPTIONS.innerRadius + depth / 3).length;
    const farThird = fromCentre.filter((distance) => distance > OPTIONS.outerRadius - depth / 3).length;
    expect(nearThird).toBeGreaterThan(OPTIONS.count * 0.2);
    expect(farThird).toBeGreaterThan(OPTIONS.count * 0.2);
  });

  it("spreads the points over every direction instead of clumping", () => {
    const { positions } = createParticleLayout(OPTIONS);
    const perOctant = new Array<number>(8).fill(0);
    for (let point = 0; point < OPTIONS.count; point++) {
      const octant =
        (positions[point * 3] > 0 ? 1 : 0) + (positions[point * 3 + 1] > 0 ? 2 : 0) + (positions[point * 3 + 2] > 0 ? 4 : 0);
      perOctant[octant] += 1;
    }
    const evenShare = OPTIONS.count / 8;
    perOctant.forEach((pointsInOctant) => {
      expect(pointsInOctant).toBeGreaterThan(evenShare * 0.85);
      expect(pointsInOctant).toBeLessThan(evenShare * 1.15);
    });
  });

  it("leaves no bald poles: straight up and straight down hold their share", () => {
    const { positions } = createParticleLayout(OPTIONS);
    const fromCentre = distances(positions);
    // A cap within 60 degrees of a pole is a quarter of the sphere.
    const heights = fromCentre.map((distance, point) => positions[point * 3 + 1] / distance);
    const topCap = heights.filter((height) => height > 0.5).length;
    const bottomCap = heights.filter((height) => height < -0.5).length;
    expect(topCap).toBeGreaterThan(OPTIONS.count * 0.25 * 0.9);
    expect(topCap).toBeLessThan(OPTIONS.count * 0.25 * 1.1);
    expect(bottomCap).toBeGreaterThan(OPTIONS.count * 0.25 * 0.9);
    expect(bottomCap).toBeLessThan(OPTIONS.count * 0.25 * 1.1);
  });

  it("keeps every texture coordinate within the frame, so clamping never smears", () => {
    const { textureCoordinates } = createParticleLayout(OPTIONS);
    expect(textureCoordinates.every((coordinate) => coordinate >= 0 && coordinate <= 1)).toBe(true);
  });

  it("gives each point the texture coordinate of its own direction", () => {
    const { positions, textureCoordinates } = createParticleLayout(OPTIONS);
    for (const point of [0, 1, 4000, 7999]) {
      const expected = mirroredTextureCoordinate(
        positions[point * 3],
        positions[point * 3 + 1],
        positions[point * 3 + 2],
        OPTIONS.tilesAcross,
        OPTIONS.tilesDown,
      );
      expect(textureCoordinates[point * 2]).toBeCloseTo(expected.across, 3);
      expect(textureCoordinates[point * 2 + 1]).toBeCloseTo(expected.down, 3);
    }
  });
});

describe("mirroredTextureCoordinate", () => {
  it("does not depend on how far away the point is", () => {
    const near = mirroredTextureCoordinate(0.3, 0.2, -0.9, 4, 2);
    const far = mirroredTextureCoordinate(1.5, 1.0, -4.5, 4, 2);
    expect(far.across).toBeCloseTo(near.across, 10);
    expect(far.down).toBeCloseTo(near.down, 10);
  });

  it("gives neighbouring directions neighbouring coordinates", () => {
    const here = mirroredTextureCoordinate(0.5, 0.3, -0.8, 4, 2);
    const nextDoor = mirroredTextureCoordinate(0.505, 0.3, -0.8, 4, 2);
    expect(Math.abs(here.across - nextDoor.across)).toBeLessThan(0.02);
    expect(Math.abs(here.down - nextDoor.down)).toBeLessThan(0.02);
  });

  it("meets itself with no seam where the longitude wraps round", () => {
    // Longitude wraps directly behind the viewer (+Z), from one side of X = 0 to the other.
    const oneSide = mirroredTextureCoordinate(0.001, 0.2, 1, 4, 2);
    const otherSide = mirroredTextureCoordinate(-0.001, 0.2, 1, 4, 2);
    expect(Math.abs(oneSide.across - otherSide.across)).toBeLessThan(0.01);
    expect(Math.abs(oneSide.down - otherSide.down)).toBeLessThan(0.01);
  });

  it("covers the whole frame once per tile", () => {
    const acrossValues: number[] = [];
    const steps = 400;
    // A quarter turn is one tile when there are four across.
    for (let step = 0; step <= steps; step++) {
      const longitude = (step / steps) * (Math.PI / 2);
      acrossValues.push(mirroredTextureCoordinate(Math.sin(longitude), 0, -Math.cos(longitude), 4, 2).across);
    }
    expect(Math.min(...acrossValues)).toBeLessThan(0.01);
    expect(Math.max(...acrossValues)).toBeGreaterThan(0.99);
  });

  it("stays within the frame for every direction, the poles included", () => {
    const directions = [
      [0, 1, 0],
      [0, -1, 0],
      [1, 0, 0],
      [-1, 0, 0],
      [0, 0, 1],
      [0, 0, -1],
    ];
    directions.forEach(([x, y, z]) => {
      const { across, down } = mirroredTextureCoordinate(x, y, z, 6, 3);
      expect(across).toBeGreaterThanOrEqual(0);
      expect(across).toBeLessThanOrEqual(1);
      expect(down).toBeGreaterThanOrEqual(0);
      expect(down).toBeLessThanOrEqual(1);
    });
  });
});
