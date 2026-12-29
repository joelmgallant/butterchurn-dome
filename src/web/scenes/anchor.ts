import type * as THREE from "three";
import type { FrameInfo } from "./types";

/**
 * For scenes with near geometry. Following the head every frame (as the dome does) would
 * cancel the parallax that makes them read as 3D, so they are centred on the head once, each
 * time they are swapped in, which happens behind the black of the transition.
 *
 * "Swapped in" is the moment the scene's object is attached to the scene graph: three.js
 * reports that as an `added` event, and only the scene being drawn is attached. Going by a gap
 * between updates would not do, because a stalled frame is also a gap, and the scene would
 * jump to the head in full view.
 *
 * `sceneObject` is the scene's own object; `anchored` is what gets moved, when that is only a
 * part of the scene. Call the returned function at the start of every update.
 */
export function createAnchor(
  sceneObject: THREE.Object3D,
  anchored: THREE.Object3D = sceneObject,
): (frame: FrameInfo) => void {
  let swappedIn = true;
  sceneObject.addEventListener("added", () => {
    swappedIn = true;
  });
  return (frame) => {
    if (!swappedIn) return;
    anchored.position.copy(frame.head);
    swappedIn = false;
  };
}
