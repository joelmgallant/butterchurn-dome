import * as THREE from "three";
import { OVERLAY_RENDER_ORDER } from "./scenes/types";

/** Well inside the far plane and outside the near one, for either eye. */
const RADIUS_M = 0.5;

/**
 * The black that scene changes fade through: a sphere around the viewer's head, parented to
 * the camera. It is geometry so that it covers both eyes in a headset, where a page overlay
 * does not show, and so that no scene's shader has to know about fading.
 */
export function createCurtain() {
  const material = new THREE.MeshBasicMaterial({
    color: 0x000000,
    side: THREE.BackSide,
    transparent: true,
    opacity: 0,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(RADIUS_M, 16, 12), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = OVERLAY_RENDER_ORDER;
  mesh.visible = false;

  return {
    mesh,
    /** 1 shows the scene untouched, 0 hides it. Outside a transition the curtain is not drawn at all. */
    setBrightness(brightness: number) {
      mesh.visible = brightness < 1;
      material.opacity = 1 - brightness;
    },
  };
}
