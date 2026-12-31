import { describe, expect, it } from "vitest";
import { createPlaneReader } from "../src/web/room/planeReader";

/** Made-up stand-ins for what the headset hands over: a plane, a frame holding planes, and poses. */
interface FakePlane {
  planeSpace: object;
  polygon: { x: number; y: number; z: number }[];
  lastChangedTime: number;
  /** Where the plane is this frame, or null when the headset has no pose for it. */
  position: [number, number, number] | null;
}

function plane(position: FakePlane["position"], width = 2, depth = 2, lastChangedTime = 100): FakePlane {
  const polygon = [
    { x: -width / 2, y: 0, z: -depth / 2 },
    { x: width / 2, y: 0, z: -depth / 2 },
    { x: width / 2, y: 0, z: depth / 2 },
    { x: -width / 2, y: 0, z: depth / 2 },
  ];
  return { planeSpace: {}, polygon, lastChangedTime, position };
}

function frameWith(planes: FakePlane[] | undefined) {
  const asked: object[] = [];
  const frame = {
    detectedPlanes: planes && new Set(planes),
    getPose(space: object) {
      asked.push(space);
      const found = planes?.find((candidate) => candidate.planeSpace === space);
      if (!found?.position) return undefined;
      const [x, y, z] = found.position;
      return { transform: { matrix: new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]) } };
    },
  };
  return { frame: frame as unknown as XRFrame, asked };
}

const SPACE = {} as XRReferenceSpace;
const HEAD = { x: 0, y: 1.6, z: 0 };

describe("createPlaneReader", () => {
  it("turns the frame's planes into surfaces, largest first, facing the head", () => {
    const reader = createPlaneReader();
    const [table, floor, ceiling] = [plane([0, 0.75, -1], 1.2, 0.6), plane([0, 0, 0], 4, 4), plane([0, 2.5, 0], 3, 3)];
    const surfaces = reader.read(frameWith([table, floor, ceiling]).frame, SPACE, HEAD);
    expect(surfaces.map((surface) => surface.centre)).toEqual([[0, 0, 0], [0, 2.5, 0], [0, 0.75, -1]]);
    expect(surfaces.map((surface) => surface.normal[1])).toEqual([1, -1, 1]);
    expect(surfaces[2].halfAcross).toBeCloseTo(0.6);
  });

  it("does not work unchanged planes out again", () => {
    const reader = createPlaneReader();
    const planes = [plane([0, 0, 0]), plane([0, 2.5, 0])];
    const first = reader.read(frameWith(planes).frame, SPACE, HEAD);
    const next = frameWith(planes);
    expect(reader.read(next.frame, SPACE, HEAD)).toBe(first);
    expect(next.asked).toHaveLength(0);
  });

  it("reads again when a plane's lastChangedTime changes", () => {
    const reader = createPlaneReader();
    const floor = plane([0, 0, 0]);
    const first = reader.read(frameWith([floor]).frame, SPACE, HEAD);
    floor.lastChangedTime = 250;
    floor.position = [0, 0.02, 0];
    const second = reader.read(frameWith([floor]).frame, SPACE, HEAD);
    expect(second).not.toBe(first);
    expect(second[0].centre[1]).toBeCloseTo(0.02);
  });

  it("reads again when a plane is added or removed", () => {
    const reader = createPlaneReader();
    const [floor, table] = [plane([0, 0, 0], 4, 4), plane([0, 0.75, -1], 1.2, 0.6)];
    expect(reader.read(frameWith([floor]).frame, SPACE, HEAD)).toHaveLength(1);
    expect(reader.read(frameWith([floor, table]).frame, SPACE, HEAD)).toHaveLength(2);
    const afterRemoval = reader.read(frameWith([table]).frame, SPACE, HEAD);
    expect(afterRemoval.map((surface) => surface.centre)).toEqual([[0, 0.75, -1]]);
  });

  it("reads again when one plane is swapped for another, the count staying the same", () => {
    const reader = createPlaneReader();
    reader.read(frameWith([plane([0, 0, 0])]).frame, SPACE, HEAD);
    const swapped = reader.read(frameWith([plane([0, 2.5, 0])]).frame, SPACE, HEAD);
    expect(swapped[0].centre).toEqual([0, 2.5, 0]);
  });

  it("gives no surface for a plane with no pose this frame, and tries it again on the next", () => {
    const reader = createPlaneReader();
    const [floor, lost] = [plane([0, 0, 0]), plane(null)];
    expect(reader.read(frameWith([floor, lost]).frame, SPACE, HEAD)).toHaveLength(1);
    lost.position = [0, 2.5, 0];
    expect(reader.read(frameWith([floor, lost]).frame, SPACE, HEAD)).toHaveLength(2);
  });

  it("gives nothing, and no error, for a frame without detectedPlanes, with no planes, or with no frame at all", () => {
    const reader = createPlaneReader();
    expect(reader.read(frameWith(undefined).frame, SPACE, HEAD)).toEqual([]);
    expect(reader.read(frameWith([]).frame, SPACE, HEAD)).toEqual([]);
    expect(reader.read(null, SPACE, HEAD)).toEqual([]);
    expect(reader.read(frameWith([plane([0, 0, 0])]).frame, null, HEAD)).toEqual([]);
  });

  it("reads afresh after a spell with nothing, as when a new session starts", () => {
    const reader = createPlaneReader();
    const planes = [plane([0, 0, 0])];
    reader.read(frameWith(planes).frame, SPACE, HEAD);
    reader.read(null, null, HEAD);
    const again = frameWith(planes);
    expect(reader.read(again.frame, SPACE, HEAD)).toHaveLength(1);
    expect(again.asked).toHaveLength(1);
  });

  it("reads again when the reference space is a different one: the same planes are then somewhere else", () => {
    const reader = createPlaneReader();
    const planes = [plane([0, 0, 0])];
    reader.read(frameWith(planes).frame, SPACE, HEAD);
    const moved = frameWith(planes);
    reader.read(moved.frame, {} as XRReferenceSpace, HEAD);
    expect(moved.asked).toHaveLength(1);
  });

  it("keeps the largest sixteen of a room with more planes than the shader has room for", () => {
    const reader = createPlaneReader();
    const many = Array.from({ length: 20 }, (_unused, index) => plane([0, index, 0], index + 1, 1));
    const surfaces = reader.read(frameWith(many).frame, SPACE, { x: 0, y: -1, z: 0 });
    expect(surfaces).toHaveLength(16);
    expect(surfaces[0].halfAcross).toBeCloseTo(10);
  });

  it("faces a surface towards the head when it is first read or changes, and leaves the others as they were faced", () => {
    const reader = createPlaneReader();
    const [table, wall] = [plane([0, 0.75, -1], 1.2, 0.6), plane([0, 0, 0], 4, 4)];
    const standing = reader.read(frameWith([table, wall]).frame, SPACE, HEAD);
    expect(standing.find((surface) => surface.centre[1] === 0.75)?.normal[1]).toBe(1);
    // The viewer sits down, head below the table top, and the headset updates the other plane.
    wall.lastChangedTime = 300;
    const next = frameWith([table, wall]);
    const sitting = reader.read(next.frame, SPACE, { x: 0, y: 0.5, z: 0 });
    expect(sitting.find((surface) => surface.centre[1] === 0.75)?.normal[1]).toBe(1);
    expect(next.asked).toEqual([wall.planeSpace]);
  });

  it("keeps what it has read of the other planes when one has no pose, and asks only for that one again", () => {
    const reader = createPlaneReader();
    const [floor, lost] = [plane([0, 0, 0]), plane(null)];
    reader.read(frameWith([floor, lost]).frame, SPACE, HEAD);
    const next = frameWith([floor, lost]);
    expect(reader.read(next.frame, SPACE, HEAD)).toHaveLength(1);
    expect(next.asked).toEqual([lost.planeSpace]);
  });

  it("works every surface out afresh after being told to forget, as when the viewer recentres the headset", () => {
    const reader = createPlaneReader();
    const floor = plane([0, 0, 0]);
    reader.read(frameWith([floor]).frame, SPACE, HEAD);
    // The same plane, unchanged, but the origin has moved under it.
    floor.position = [3, 0, 1];
    reader.forget();
    const recentred = reader.read(frameWith([floor]).frame, SPACE, HEAD);
    expect(recentred[0].centre).toEqual([3, 0, 1]);
  });
});
