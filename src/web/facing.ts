import * as THREE from "three";

/** Shorter than this once flattened, a direction is straight up or down as near as makes no difference. */
const MIN_HORIZONTAL_LENGTH = 1e-4;

/**
 * The way the viewer is facing along the floor: a looking direction with its height removed,
 * one unit long. Scenes that are placed ahead of the viewer use it, so looking up or down as
 * one comes in does not put it overhead or underfoot. Looking straight up or down faces
 * nowhere along the floor, and that falls back to -Z, which is ahead when a session starts.
 */
export function horizontalForward(direction: THREE.Vector3, target = new THREE.Vector3()): THREE.Vector3 {
  const length = Math.hypot(direction.x, direction.z);
  if (!(length > MIN_HORIZONTAL_LENGTH)) return target.set(0, 0, -1);
  return target.set(direction.x / length, 0, direction.z / length);
}
