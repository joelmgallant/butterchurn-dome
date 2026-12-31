import * as THREE from "three";
import type { Surface } from "./surfaces";

/**
 * The fake room drawn as faint outlines, on the flat page only. The real room is seen through
 * the headset; the fake one cannot be seen at all, and a splash on a surface nobody can see
 * reads as a bug in the picture. With the outlines, the page check's screenshots show where the
 * floor, the walls and the table are, and so whether the swarm lands on them.
 */

/** Dim enough to stay behind the swarm, and thin: the page check does not count it as a picture. */
const OUTLINE_COLOUR = 0x35506a;

/** The four edges of each surface's rectangle, as pairs of ends. */
export function createFakeRoomOutline(surfaces: readonly Surface[]): THREE.LineSegments {
  const ends: number[] = [];
  for (const { centre, across, up, halfAcross, halfUp } of surfaces) {
    const corner = (alongAcross: number, alongUp: number) =>
      centre.map((value, axis) => value + across[axis] * halfAcross * alongAcross + up[axis] * halfUp * alongUp);
    const corners = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
    corners.forEach((start, index) => ends.push(...start, ...corners[(index + 1) % corners.length]));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(ends, 3));
  const outline = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: OUTLINE_COLOUR, depthTest: false, depthWrite: false }));
  // Under the scene, so the swarm's light adds on top of it.
  outline.renderOrder = -1;
  outline.frustumCulled = false;
  return outline;
}
