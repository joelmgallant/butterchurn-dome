import * as THREE from "three";
import { MAX_SURFACES, type Surface } from "../room/surfaces";
import { landAmount } from "./swarmLanding";
import type { FrameInfo } from "./types";

/**
 * What the swarm's shader is told about the real room: the uniforms the landing chunk reads
 * (see swarmLanding.ts), and the step that fills them each frame.
 */

const vectors = <Kind>(make: () => Kind): Kind[] => Array.from({ length: MAX_SURFACES }, make);

export function createRoomUniforms() {
  return {
    surfaceCount: { value: 0 },
    surfaceCentres: { value: vectors(() => new THREE.Vector3()) },
    surfaceNormals: { value: vectors(() => new THREE.Vector3()) },
    surfaceAcrosses: { value: vectors(() => new THREE.Vector3()) },
    surfaceUps: { value: vectors(() => new THREE.Vector3()) },
    surfaceHalves: { value: vectors(() => new THREE.Vector2()) },
    landAmount: { value: 0 },
  };
}

export type RoomUniforms = ReturnType<typeof createRoomUniforms>;

/**
 * Returns the step to run each frame. The surfaces are copied only when the list handed over
 * is a different one from last frame's: the room's readers hand back the same list until the
 * room changes, which is rare.
 */
export function createRoomUpdate(uniforms: RoomUniforms, { land }: { land: boolean }): (frame: FrameInfo) => void {
  let written: readonly Surface[] | null = null;
  return ({ room, surfaces }) => {
    if (!land) return;
    if (surfaces !== written) {
      written = surfaces;
      const used = surfaces.slice(0, MAX_SURFACES);
      uniforms.surfaceCount.value = used.length;
      used.forEach((surface, index) => {
        uniforms.surfaceCentres.value[index].fromArray(surface.centre);
        uniforms.surfaceNormals.value[index].fromArray(surface.normal);
        uniforms.surfaceAcrosses.value[index].fromArray(surface.across);
        uniforms.surfaceUps.value[index].fromArray(surface.up);
        uniforms.surfaceHalves.value[index].set(surface.halfAcross, surface.halfUp);
      });
    }
    uniforms.landAmount.value = landAmount(room, land, uniforms.surfaceCount.value);
  };
}
