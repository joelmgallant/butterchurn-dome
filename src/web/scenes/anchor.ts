import type * as THREE from "three";
import type { FrameInfo } from "./types";

/** Longer than any frame, shorter than a scene change (the fade alone takes a second). */
export const RESUME_GAP_SECONDS = 0.25;

/** Whether this update is the first after the scene was not being drawn: only the current scene is updated. */
export function resumedAfterGap(previousSeconds: number | null, seconds: number): boolean {
  return previousSeconds === null || seconds - previousSeconds > RESUME_GAP_SECONDS;
}

/**
 * For scenes with near geometry. Following the head every frame (as the dome does) would
 * cancel the parallax that makes them read as 3D, so they are centred on the head once, each
 * time they are swapped in, which happens behind the black of the transition. Call the
 * returned function at the start of every update.
 */
export function createAnchor(object: THREE.Object3D): (frame: FrameInfo) => void {
  let previousSeconds: number | null = null;
  return (frame) => {
    if (resumedAfterGap(previousSeconds, frame.seconds)) object.position.copy(frame.head);
    previousSeconds = frame.seconds;
  };
}
