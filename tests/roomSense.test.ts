import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { fakeRoomSurfaces } from "../src/web/room/fakeRoom";
import { createRoomSense } from "../src/web/room/roomSense";

/** As much of a renderer as the room sense reads: whether a session is on, and its frame. */
function flatPageRenderer(presenting = false, frame: unknown = null): THREE.WebGLRenderer {
  const xr = { isPresenting: presenting, getFrame: () => frame, getReferenceSpace: () => (frame ? {} : null) };
  return { xr } as unknown as THREE.WebGLRenderer;
}

const HEAD = new THREE.Vector3(0, 1.6, 0);

describe("createRoomSense on the flat page", () => {
  it("has nothing to go on without a headset or the fake room", () => {
    const sense = createRoomSense(flatPageRenderer(), { land: true, hide: true, fakeRoom: false });
    expect(sense.read(HEAD)).toEqual({ surfaces: [] });
    expect(sense.fakeRoomOutline).toBeNull();
  });

  it("gives the fake room's surfaces with fakeroom=1", () => {
    const sense = createRoomSense(flatPageRenderer(), { land: true, hide: true, fakeRoom: true });
    expect(sense.read(HEAD).surfaces).toEqual(fakeRoomSurfaces());
  });

  it("hands back the same list each frame, so nothing downstream takes it for a change", () => {
    const sense = createRoomSense(flatPageRenderer(), { land: true, hide: true, fakeRoom: true });
    expect(sense.read(HEAD).surfaces).toBe(sense.read(HEAD).surfaces);
  });

  it("gives no surfaces with landing off, fake room or not", () => {
    const sense = createRoomSense(flatPageRenderer(), { land: false, hide: true, fakeRoom: true });
    expect(sense.read(HEAD).surfaces).toEqual([]);
  });

  it("does not stand the fake room in for a headset session", () => {
    const sense = createRoomSense(flatPageRenderer(true), { land: true, hide: true, fakeRoom: true });
    expect(sense.read(HEAD).surfaces).toEqual([]);
  });

  it("offers the fake room's outline only with fakeroom=1, and hides it in a headset session", () => {
    expect(createRoomSense(flatPageRenderer(), { land: true, hide: true, fakeRoom: false }).fakeRoomOutline).toBeNull();
    const flat = createRoomSense(flatPageRenderer(), { land: false, hide: false, fakeRoom: true });
    flat.read(HEAD);
    expect(flat.fakeRoomOutline?.visible).toBe(true);
    const worn = createRoomSense(flatPageRenderer(true), { land: true, hide: true, fakeRoom: true });
    worn.read(HEAD);
    expect(worn.fakeRoomOutline?.visible).toBe(false);
  });
});
