import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createDepthReader } from "../src/web/room/depthReader";

/** As much of three.js's session manager as the reader uses, with a depth picture or without. */
function sessionWith({ depth = true, eyes = 2, near = 0.1, far = Infinity } = {}) {
  const texture = depth ? new THREE.Texture() : null;
  const mesh = new THREE.Mesh();
  const camera = new THREE.ArrayCamera(
    Array.from({ length: eyes }, () => Object.assign(new THREE.PerspectiveCamera(), { viewport: new THREE.Vector4(0, 0, 1680, 1760) })),
  );
  camera.near = near;
  camera.far = far;
  const asked = { mesh: 0 };
  const xr = {
    getDepthTexture: () => texture,
    // three.js makes its mesh only once there is a depth picture.
    getDepthSensingMesh: () => {
      asked.mesh += 1;
      return texture ? mesh : null;
    },
    getCamera: () => camera,
  };
  return { renderer: { xr } as unknown as Parameters<typeof createDepthReader>[0], texture, mesh, asked };
}

describe("createDepthReader", () => {
  it("has nothing while the session has no depth picture", () => {
    expect(createDepthReader(sessionWith({ depth: false }).renderer).read()).toBeNull();
  });

  it("hands on three.js's depth picture with one eye's size and the cameras' near and far", () => {
    const { renderer, texture } = sessionWith({ near: 0.1, far: Infinity });
    expect(createDepthReader(renderer).read()).toEqual({ texture, eyeWidth: 1680, eyeHeight: 1760, near: 0.1, far: Infinity });
  });

  it("keeps three.js's own depth mesh invisible, every frame: a new session makes a new one", () => {
    const { renderer, mesh } = sessionWith();
    const reader = createDepthReader(renderer);
    expect(mesh.visible).toBe(true);
    reader.read();
    expect(mesh.visible).toBe(false);
    mesh.visible = true;
    reader.read();
    expect(mesh.visible).toBe(false);
  });

  it("has nothing, and no error, before the session has an eye to draw", () => {
    expect(createDepthReader(sessionWith({ eyes: 0 }).renderer).read()).toBeNull();
  });
});
