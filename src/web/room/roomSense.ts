import type * as THREE from "three";
import type { Config } from "../config";
import { fakeRoomSurfaces } from "./fakeRoom";
import { createFakeRoomOutline } from "./fakeRoomView";
import { createPlaneReader } from "./planeReader";
import type { Surface } from "./surfaces";

/**
 * What the page knows about the real room this frame: the one thing main.ts talks to. In a
 * headset session it comes from the headset; on the flat page, from the fake room when that is
 * asked for; otherwise there is nothing, and the swarm behaves as it did before it knew.
 */
export interface RoomSense {
  /** Called once a frame. Surfaces are [] whenever there is nothing to go on. */
  read(): { surfaces: readonly Surface[] };
  /** The fake room drawn as outlines, for the flat page to add to its picture; null without `fakeroom=1`. */
  readonly fakeRoomOutline: THREE.Object3D | null;
}

const NO_SURFACES: readonly Surface[] = Object.freeze([]);

export function createRoomSense(
  renderer: THREE.WebGLRenderer,
  config: Pick<Config, "land" | "hide" | "fakeRoom">,
): RoomSense {
  // Made once: the same list every frame tells the swarm that nothing has changed.
  const fakeSurfaces: readonly Surface[] = config.fakeRoom && config.land ? fakeRoomSurfaces() : NO_SURFACES;
  const fakeRoomOutline = config.fakeRoom ? createFakeRoomOutline(fakeRoomSurfaces()) : null;
  const planes = createPlaneReader();
  return {
    fakeRoomOutline,
    read() {
      // The fake room stands in for a headset; it must never be laid over a real room.
      const presenting = renderer.xr.isPresenting;
      if (fakeRoomOutline) fakeRoomOutline.visible = !presenting;
      if (!presenting) return { surfaces: fakeSurfaces };
      // Without landing the session was not asked for planes, and none are looked for.
      if (!config.land) return { surfaces: NO_SURFACES };
      const frame = renderer.xr.getFrame();
      const referenceSpace = renderer.xr.getReferenceSpace();
      // A surface is turned to face the head when it is read, and a session's first frames can
      // arrive before the headset has a pose for the head: nothing is read until it has one.
      // The pose is asked for here because the camera is only moved to it when the frame is
      // drawn, which is after this.
      const viewer = frame && referenceSpace ? frame.getViewerPose(referenceSpace) : undefined;
      if (!viewer) return { surfaces: NO_SURFACES };
      return { surfaces: planes.read(frame, referenceSpace, viewer.transform.position) };
    },
  };
}
