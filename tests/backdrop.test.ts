import type * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createBackdrop } from "../src/web/backdrop";
import { OVERLAY_RENDER_ORDER } from "../src/web/scenes/types";

function opacityOf(mesh: THREE.Mesh): number {
  return (mesh.material as THREE.ShaderMaterial).uniforms.opacity.value;
}

describe("createBackdrop", () => {
  it("starts as solid black, drawn as an opaque object so it costs no blending", () => {
    const { mesh } = createBackdrop();
    expect(mesh.visible).toBe(true);
    expect(opacityOf(mesh)).toBe(1);
    expect((mesh.material as THREE.Material).transparent).toBe(false);
  });

  it("thins as the room comes in", () => {
    const backdrop = createBackdrop();
    backdrop.setRoomAmount(0.25);
    expect(opacityOf(backdrop.mesh)).toBe(0.75);
    expect((backdrop.mesh.material as THREE.Material).transparent).toBe(true);
    expect(backdrop.mesh.visible).toBe(true);
  });

  it("is not drawn at all once the room shows fully", () => {
    const backdrop = createBackdrop();
    backdrop.setRoomAmount(1);
    expect(backdrop.mesh.visible).toBe(false);
  });

  it("goes back to solid black", () => {
    const backdrop = createBackdrop();
    backdrop.setRoomAmount(1);
    backdrop.setRoomAmount(0);
    expect(backdrop.mesh.visible).toBe(true);
    expect(opacityOf(backdrop.mesh)).toBe(1);
    expect((backdrop.mesh.material as THREE.Material).transparent).toBe(false);
  });

  it("is drawn before any scene and far below the overlays", () => {
    const { mesh } = createBackdrop();
    expect(mesh.renderOrder).toBeLessThan(-1);
    expect(mesh.renderOrder).toBeLessThan(OVERLAY_RENDER_ORDER);
  });

  it("keeps amounts outside 0..1 from producing a negative or over-full opacity", () => {
    const backdrop = createBackdrop();
    backdrop.setRoomAmount(-2);
    expect(opacityOf(backdrop.mesh)).toBe(1);
    backdrop.setRoomAmount(3);
    expect(backdrop.mesh.visible).toBe(false);
  });
});
