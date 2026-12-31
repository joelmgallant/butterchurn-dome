import type * as THREE from "three";

/**
 * The headset's depth picture of the real room, as the swarm's shader needs it. three.js
 * already reads the picture each frame once the session has depth sensing in its GPU form;
 * this hands it on with the sizes and distances the lookup needs.
 *
 * Besides its depth mesh, which is kept from drawing below, three.js does two more things of
 * its own once a session has a depth picture, in every scene, and neither can be seen without a
 * headset: it takes its cameras' near and far from the depth data (WebXRManager.js), and it
 * skips its own background pass, which is also its per-frame clear (WebGLRenderer.js), leaving
 * the clearing of each eye's buffer to the browser. Both are for the headset pass to look at.
 */
export interface DepthView {
  /** An array texture, one layer per eye. */
  texture: THREE.Texture;
  /** Pixels across one eye's part of the frame. */
  eyeWidth: number;
  /** Pixels up one eye's part of the frame. */
  eyeHeight: number;
  /** The distance, in metres, a depth of 0 stands for. */
  near: number;
  /** The distance a depth of 1 stands for; may be Infinity. */
  far: number;
}

export interface DepthReader {
  /** Called every frame of a headset session, before the picture is drawn. Null with no depth picture. */
  read(): DepthView | null;
}

type DepthRenderer = { xr: Pick<THREE.WebXRManager, "getDepthTexture" | "getDepthSensingMesh" | "getCamera"> };

export function createDepthReader(renderer: DepthRenderer): DepthReader {
  return {
    read() {
      const texture = renderer.xr.getDepthTexture();
      const camera = renderer.xr.getCamera();
      const eye = camera.cameras[0];
      if (!texture || !eye) return null;
      // Once it has a depth picture, three.js draws a full-screen mesh of its own that writes
      // the picture into the depth buffer of every scene, and the shards test depth: they
      // would vanish behind the furniture. This phase changes only the swarm, so the mesh is
      // never drawn. three.js makes it afresh for each session, so it is hidden every frame,
      // here, before the frame is drawn.
      const mesh = renderer.xr.getDepthSensingMesh();
      if (mesh) mesh.visible = false;
      // The same eye size three.js's mesh divides by, and the near and far three.js took from
      // the depth data for its cameras: the lookup must match three.js's own.
      return { texture, eyeWidth: eye.viewport.z, eyeHeight: eye.viewport.w, near: camera.near, far: camera.far };
    },
  };
}
