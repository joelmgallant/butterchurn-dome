import type * as THREE from "three";

const RADIANS_PER_PIXEL = 0.004;
const MAX_PITCH = Math.PI / 2 - 0.01;

/** Flat-page only: drag to look around. In a headset three.js drives the camera instead. */
export function enableDragLook(element: HTMLElement, camera: THREE.Camera) {
  let yaw = 0;
  let pitch = 0;
  element.addEventListener("pointerdown", (event) => element.setPointerCapture(event.pointerId));
  element.addEventListener("pointermove", (event) => {
    if (!element.hasPointerCapture(event.pointerId)) return;
    yaw += event.movementX * RADIANS_PER_PIXEL;
    pitch = Math.min(MAX_PITCH, Math.max(-MAX_PITCH, pitch + event.movementY * RADIANS_PER_PIXEL));
    camera.rotation.set(pitch, yaw, 0, "YXZ");
  });
}
