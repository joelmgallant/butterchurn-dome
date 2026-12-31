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
  return onSwapIn(sceneObject, (frame) => anchored.position.copy(frame.head));
}

/** The turn about the vertical axis that points an object's own -z along `forward` (a horizontal unit vector). */
export function facingYaw(forward: { x: number; z: number }): number {
  return Math.atan2(-forward.x, -forward.z);
}

/**
 * For the swarm, which sits in the room round and ahead of the viewer. Placed once per swap-in
 * like the above, but on the floor under the head and turned to face the way the viewer is
 * facing at that moment: the object's own -z is then "ahead". Heights inside it are measured
 * from the floor, so what it holds is at the same place in the room whether the viewer is
 * sitting or standing. `onPlaced` is told how high the head was, for whatever is centred on it.
 */
export function createFloorAnchor(
  sceneObject: THREE.Object3D,
  onPlaced: (headHeight: number) => void,
): (frame: FrameInfo) => void {
  return onSwapIn(sceneObject, ({ head, forward }) => {
    sceneObject.position.set(head.x, 0, head.z);
    sceneObject.rotation.set(0, facingYaw(forward), 0);
    onPlaced(head.y);
  });
}

/** Runs `place` on the first update after each time the scene's object is attached. */
function onSwapIn(sceneObject: THREE.Object3D, place: (frame: FrameInfo) => void): (frame: FrameInfo) => void {
  let swappedIn = true;
  sceneObject.addEventListener("added", () => {
    swappedIn = true;
  });
  return (frame) => {
    if (!swappedIn) return;
    place(frame);
    swappedIn = false;
  };
}
