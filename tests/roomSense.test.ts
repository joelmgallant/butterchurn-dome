import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { fakeRoomSurfaces } from "../src/web/room/fakeRoom";
import { createRoomSense } from "../src/web/room/roomSense";

/** As much of a renderer as the room sense reads: whether a session is on, and its frame. */
function flatPageRenderer(presenting = false, frame: unknown = null): THREE.WebGLRenderer {
  const xr = { isPresenting: presenting, getFrame: () => frame, getReferenceSpace: () => (frame ? {} : null) };
  return { xr } as unknown as THREE.WebGLRenderer;
}

/** A session frame holding one made-up plane, a 2 m square floor at the origin, and the head's pose or none. */
function frameWithFloor(headHeight: number | null = 1.6) {
  const corner = (x: number, z: number) => ({ x, y: 0, z });
  const floor = { planeSpace: {}, polygon: [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], lastChangedTime: 1 };
  const matrix = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const getViewerPose = () => (headHeight === null ? undefined : { transform: { position: { x: 0, y: headHeight, z: 0 } } });
  return { detectedPlanes: new Set([floor]), getPose: () => ({ transform: { matrix } }), getViewerPose };
}

describe("createRoomSense on the flat page", () => {
  it("has nothing to go on without a headset or the fake room", () => {
    const sense = createRoomSense(flatPageRenderer(), { land: true, hide: true, fakeRoom: false });
    expect(sense.read()).toEqual({ surfaces: [] });
    expect(sense.fakeRoomOutline).toBeNull();
  });

  it("gives the fake room's surfaces with fakeroom=1", () => {
    const sense = createRoomSense(flatPageRenderer(), { land: true, hide: true, fakeRoom: true });
    expect(sense.read().surfaces).toEqual(fakeRoomSurfaces());
  });

  it("hands back the same list each frame, so nothing downstream takes it for a change", () => {
    const sense = createRoomSense(flatPageRenderer(), { land: true, hide: true, fakeRoom: true });
    expect(sense.read().surfaces).toBe(sense.read().surfaces);
  });

  it("gives no surfaces with landing off, fake room or not", () => {
    const sense = createRoomSense(flatPageRenderer(), { land: false, hide: true, fakeRoom: true });
    expect(sense.read().surfaces).toEqual([]);
  });

  it("does not stand the fake room in for a headset session", () => {
    const sense = createRoomSense(flatPageRenderer(true), { land: true, hide: true, fakeRoom: true });
    expect(sense.read().surfaces).toEqual([]);
  });

  it("offers the fake room's outline only with fakeroom=1, and hides it in a headset session", () => {
    expect(createRoomSense(flatPageRenderer(), { land: true, hide: true, fakeRoom: false }).fakeRoomOutline).toBeNull();
    const flat = createRoomSense(flatPageRenderer(), { land: false, hide: false, fakeRoom: true });
    flat.read();
    expect(flat.fakeRoomOutline?.visible).toBe(true);
    const worn = createRoomSense(flatPageRenderer(true), { land: true, hide: true, fakeRoom: true });
    worn.read();
    expect(worn.fakeRoomOutline?.visible).toBe(false);
  });
});

describe("createRoomSense in a headset session", () => {
  it("gives the session's planes as surfaces", () => {
    const sense = createRoomSense(flatPageRenderer(true, frameWithFloor()), { land: true, hide: true, fakeRoom: false });
    const { surfaces } = sense.read();
    expect(surfaces).toHaveLength(1);
    expect(surfaces[0]).toMatchObject({ centre: [0, 0, 0], normal: [0, 1, 0], halfAcross: 1, halfUp: 1 });
  });

  it("does not look for planes with landing off", () => {
    const sense = createRoomSense(flatPageRenderer(true, frameWithFloor()), { land: false, hide: true, fakeRoom: false });
    expect(sense.read().surfaces).toEqual([]);
  });

  it("has no surfaces, and no error, before the session's first frame", () => {
    const sense = createRoomSense(flatPageRenderer(true), { land: true, hide: true, fakeRoom: false });
    expect(sense.read().surfaces).toEqual([]);
  });

  it("faces each surface towards the head as the headset has it this frame", () => {
    const below = createRoomSense(flatPageRenderer(true, frameWithFloor(-1)), { land: true, hide: true, fakeRoom: false });
    expect(below.read().surfaces[0].normal).toEqual([-0, -1, -0]);
  });

  it("reads no surface until the headset has a pose for the head, which is what a surface is turned to face", () => {
    const sense = createRoomSense(flatPageRenderer(true, frameWithFloor(null)), { land: true, hide: true, fakeRoom: false });
    expect(sense.read().surfaces).toEqual([]);
  });
});
