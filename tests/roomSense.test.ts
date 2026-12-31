import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { fakeRoomSurfaces } from "../src/web/room/fakeRoom";
import { createRoomSense } from "../src/web/room/roomSense";

/** As much of a renderer as the room sense reads: whether a session is on, its frame, and its depth picture. */
function flatPageRenderer(
  presenting = false,
  frame: unknown = null,
  depthTexture: THREE.Texture | null = null,
  blendMode: XREnvironmentBlendMode = "alpha-blend",
) {
  const depthMesh = new THREE.Mesh();
  const referenceSpace = new EventTarget();
  const eye = Object.assign(new THREE.PerspectiveCamera(), { viewport: new THREE.Vector4(0, 0, 1680, 1760) });
  const camera = new THREE.ArrayCamera([eye]);
  const xr = {
    isPresenting: presenting,
    getFrame: () => frame,
    getReferenceSpace: () => (frame ? referenceSpace : null),
    getEnvironmentBlendMode: () => (presenting ? blendMode : undefined),
    getDepthTexture: () => depthTexture,
    getDepthSensingMesh: () => (depthTexture ? depthMesh : null),
    getCamera: () => camera,
  };
  const getDrawingBufferSize = (target: THREE.Vector2) => target.set(1280, 800);
  return Object.assign({ xr, getDrawingBufferSize } as unknown as THREE.WebGLRenderer, { depthMesh, referenceSpace });
}

/** A session frame holding one made-up plane, a 2 m square floor at the origin, and the head's pose or none. */
function frameWithFloor(headHeight: number | null = 1.6) {
  const origin = { x: 0, z: 0 };
  const corner = (x: number, z: number) => ({ x, y: 0, z });
  const floor = { planeSpace: {}, polygon: [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], lastChangedTime: 1 };
  const pose = () => ({ transform: { matrix: new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, origin.x, 0, origin.z, 1]) } });
  const getViewerPose = () => (headHeight === null ? undefined : { transform: { position: { x: 0, y: headHeight, z: 0 } } });
  return { detectedPlanes: new Set([floor]), getPose: pose, getViewerPose, origin };
}

describe("createRoomSense on the flat page", () => {
  it("has nothing to go on without a headset or the fake room", () => {
    const sense = createRoomSense(flatPageRenderer(), { land: true, hide: true, fakeRoom: false });
    expect(sense.read()).toEqual({ surfaces: [], depth: null });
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
  it("gives the fake depth picture with fakeroom=1, its two eyes the two halves of the picture being drawn", () => {
    const sense = createRoomSense(flatPageRenderer(), { land: true, hide: true, fakeRoom: true });
    expect(sense.read().depth).toMatchObject({ eyeWidth: 640, eyeHeight: 800, near: 0.1, far: 100 });
  });

  it("gives no depth picture with hiding off, fake room or not", () => {
    const sense = createRoomSense(flatPageRenderer(), { land: true, hide: false, fakeRoom: true });
    expect(sense.read().depth).toBeNull();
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

  it("gives the session's depth picture, and keeps three.js's own depth mesh from drawing", () => {
    const texture = new THREE.Texture();
    const renderer = flatPageRenderer(true, frameWithFloor(), texture);
    const sense = createRoomSense(renderer, { land: true, hide: true, fakeRoom: true });
    expect(sense.read().depth).toMatchObject({ texture, eyeWidth: 1680, eyeHeight: 1760 });
    expect(renderer.depthMesh.visible).toBe(false);
  });

  it("keeps three.js's depth mesh from drawing even with hiding off, and hands no depth on", () => {
    const renderer = flatPageRenderer(true, frameWithFloor(), new THREE.Texture());
    const sense = createRoomSense(renderer, { land: true, hide: false, fakeRoom: false });
    expect(sense.read().depth).toBeNull();
    expect(renderer.depthMesh.visible).toBe(false);
  });

  it("has no depth picture in a session that has none", () => {
    const sense = createRoomSense(flatPageRenderer(true, frameWithFloor()), { land: true, hide: true, fakeRoom: true });
    expect(sense.read().depth).toBeNull();
  });

  it("reads the planes again when the viewer recentres the headset: none has changed, but each is somewhere else", () => {
    const frame = frameWithFloor();
    const renderer = flatPageRenderer(true, frame);
    const sense = createRoomSense(renderer, { land: true, hide: true, fakeRoom: false });
    expect(sense.read().surfaces[0].centre).toEqual([0, 0, 0]);
    frame.origin.x = 2;
    expect(sense.read().surfaces[0].centre).toEqual([0, 0, 0]);
    renderer.referenceSpace.dispatchEvent(new Event("reset"));
    expect(sense.read().surfaces[0].centre).toEqual([2, 0, 0]);
  });

  it("gives nothing in a full VR session, which has no room to show: the depth mesh is still kept from drawing", () => {
    const renderer = flatPageRenderer(true, frameWithFloor(), new THREE.Texture(), "opaque");
    const sense = createRoomSense(renderer, { land: true, hide: true, fakeRoom: false });
    expect(sense.read()).toEqual({ surfaces: [], depth: null });
    expect(renderer.depthMesh.visible).toBe(false);
  });
});
