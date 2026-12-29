import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { ROOM_ALPHA_GLSL, roomAlpha, showRoomThrough } from "../src/web/scenes/roomAlpha";

describe("roomAlpha", () => {
  it("is solid in full VR whatever the colour", () => {
    expect(roomAlpha([0, 0, 0], 0)).toBe(1);
    expect(roomAlpha([0.2, 0.9, 0.1], 0)).toBe(1);
  });

  it("is the brightest channel with the room fully showing", () => {
    expect(roomAlpha([0.2, 0.9, 0.1], 1)).toBeCloseTo(0.9);
    expect(roomAlpha([0, 0, 0], 1)).toBe(0);
    expect(roomAlpha([0.1, 0.2, 0.7], 1)).toBeCloseTo(0.7);
  });

  it("moves evenly between the two as the room comes in", () => {
    expect(roomAlpha([0.5, 0, 0], 0.5)).toBeCloseTo(0.75);
  });

  it("never leaves 0..1 for a colour brightened past white", () => {
    expect(roomAlpha([1.8, 0.4, 0.2], 1)).toBe(1);
  });
});

describe("ROOM_ALPHA_GLSL", () => {
  it("declares the function the scene shaders call", () => {
    expect(ROOM_ALPHA_GLSL).toContain("float roomAlpha(vec3 colour, float room)");
  });
});

describe("showRoomThrough", () => {
  const material = () => new THREE.ShaderMaterial({ uniforms: { room: { value: 0 } } });

  it("hands the amount to the shader", () => {
    const dome = material();
    showRoomThrough(dome, 0.6);
    expect(dome.uniforms.room.value).toBe(0.6);
  });

  it("blends only while some of the room shows, so full VR pays nothing for it", () => {
    const dome = material();
    showRoomThrough(dome, 0);
    expect(dome.transparent).toBe(false);
    showRoomThrough(dome, 0.01);
    expect(dome.transparent).toBe(true);
    showRoomThrough(dome, 0);
    expect(dome.transparent).toBe(false);
  });
});
