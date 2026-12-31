import * as THREE from "three";
import { MAX_SURFACES, type Surface } from "../room/surfaces";
import { hideAmount } from "./swarmHiding";
import { landAmount } from "./swarmLanding";
import type { FrameInfo } from "./types";

/**
 * What the swarm's shader is told about the real room: the uniforms the landing and hiding
 * chunks read (see swarmLanding.ts and swarmHiding.ts), and the step that fills them each frame.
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
    // With no depth picture three.js binds an empty one, and the shader does not look at it.
    roomDepth: { value: null as THREE.Texture | null },
    roomDepthEyeSize: { value: new THREE.Vector2(1, 1) },
    roomDepthRange: { value: new THREE.Vector2(0.1, 0) },
    hideAmount: { value: 0 },
  };
}

export type RoomUniforms = ReturnType<typeof createRoomUniforms>;

/** The surfaces are copied only when the list is a different one: the room's readers hand back the same list until the room changes. */
function createLandingUpdate(uniforms: RoomUniforms): (frame: FrameInfo) => void {
  let written: readonly Surface[] | null = null;
  return ({ room, surfaces }) => {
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
    uniforms.landAmount.value = landAmount(room, true, uniforms.surfaceCount.value);
  };
}

/** The depth picture is the headset's own texture, new every frame: it is handed over, never copied. */
function updateHiding(uniforms: RoomUniforms, { room, depth }: FrameInfo): void {
  uniforms.roomDepth.value = depth?.texture ?? null;
  uniforms.hideAmount.value = hideAmount(room, true, depth !== null);
  if (!depth) return;
  uniforms.roomDepthEyeSize.value.set(depth.eyeWidth, depth.eyeHeight);
  // near / far is 0 for the infinite far the headset reports: see metresFromDepth().
  uniforms.roomDepthRange.value.set(depth.near, depth.near / depth.far);
}

/** Returns the step to run each frame. An effect that is off is left exactly as it was made: at rest. */
export function createRoomUpdate(uniforms: RoomUniforms, { land, hide }: { land: boolean; hide: boolean }): (frame: FrameInfo) => void {
  const updateLanding = createLandingUpdate(uniforms);
  return (frame) => {
    if (land) updateLanding(frame);
    if (hide) updateHiding(uniforms, frame);
  };
}
