import * as THREE from "three";
import type { Config } from "../config";
import { createDepthReader, type DepthView } from "./depthReader";
import { FAKE_EYES, createFakeDepth, fakeRoomSurfaces } from "./fakeRoom";
import { createFakeRoomOutline } from "./fakeRoomView";
import { createPlaneReader } from "./planeReader";
import type { Surface } from "./surfaces";

/**
 * What the page knows about the real room this frame: the one thing main.ts talks to. In a
 * headset session it comes from the headset; on the flat page, from the fake room when that is
 * asked for; otherwise there is nothing, and the swarm behaves as it did before it knew.
 */
export interface RoomSense {
  /** Called once a frame, before it is drawn. Surfaces are [] and depth is null whenever there is nothing to go on. */
  read(): { surfaces: readonly Surface[]; depth: DepthView | null };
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
  const fakeDepth = config.fakeRoom && config.hide ? createFakeDepth() : null;
  const drawingSize = new THREE.Vector2();
  const planes = createPlaneReader();
  const depthReader = createDepthReader(renderer);

  /** The fake depth picture is fixed to the view: its eyes are the two halves of whatever is being drawn into now. */
  function fakeDepthNow(): DepthView | null {
    if (!fakeDepth) return null;
    renderer.getDrawingBufferSize(drawingSize);
    fakeDepth.eyeWidth = drawingSize.x / FAKE_EYES;
    fakeDepth.eyeHeight = drawingSize.y;
    return fakeDepth;
  }

  // Recentring the headset moves the origin under every plane without changing any of them:
  // the reference space says so with a `reset`, and everything read is then read again.
  let listeningTo: XRReferenceSpace | null = null;
  function listenForRecentre(referenceSpace: XRReferenceSpace): void {
    if (referenceSpace === listeningTo) return;
    listeningTo = referenceSpace;
    referenceSpace.addEventListener("reset", planes.forget);
  }

  /** The session's planes, or nothing without landing: the session was then not asked for them. */
  function sessionSurfaces(): readonly Surface[] {
    if (!config.land) return NO_SURFACES;
    const frame = renderer.xr.getFrame();
    const referenceSpace = renderer.xr.getReferenceSpace();
    // A surface is turned to face the head when it is read, and a session's first frames can
    // arrive before the headset has a pose for the head: nothing is read until it has one.
    // The pose is asked for here because the camera is only moved to it when the frame is
    // drawn, which is after this.
    const viewer = frame && referenceSpace ? frame.getViewerPose(referenceSpace) : undefined;
    if (!frame || !referenceSpace || !viewer) return NO_SURFACES;
    listenForRecentre(referenceSpace);
    return planes.read(frame, referenceSpace, viewer.transform.position);
  }

  return {
    fakeRoomOutline,
    read() {
      // The fake room stands in for a headset; it must never be laid over a real room.
      const presenting = renderer.xr.isPresenting;
      if (fakeRoomOutline) fakeRoomOutline.visible = !presenting;
      if (!presenting) return { surfaces: fakeSurfaces, depth: fakeDepthNow() };
      // The depth reader runs whatever the options say: it is also what keeps three.js's own
      // depth mesh from ever being drawn.
      const depth = depthReader.read();
      // A full VR session has no room to show, whatever the room toggle says: the swarm must
      // not land on walls, or hide behind furniture, that the viewer cannot see.
      if (renderer.xr.getEnvironmentBlendMode() === "opaque") return { surfaces: NO_SURFACES, depth: null };
      return { surfaces: sessionSurfaces(), depth: config.hide ? depth : null };
    },
  };
}
