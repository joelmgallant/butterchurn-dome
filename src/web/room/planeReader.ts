import { largestSurfaces, surfaceFromPlane, type Surface } from "./surfaces";

/**
 * Reads the flat surfaces the headset knows about (from the room setup done on it) into the
 * swarm's surfaces. They can take a few seconds to arrive after a session starts and they can
 * change, so the frame is asked every time; but a surface is worked out again only when its
 * plane is new or its `lastChangedTime` has changed, which is rare.
 */

const NO_SURFACES: readonly Surface[] = Object.freeze([]);

type PlaneFrame = Pick<XRFrame, "detectedPlanes" | "getPose">;

export interface PlaneReader {
  /**
   * The surfaces for this frame. The same list is handed back until the planes change. A frame
   * without planes (a browser without plane detection, the feature refused, no room setup) gives
   * the empty list. `head` is where the viewer is: each surface is turned to face it when read.
   */
  read(frame: PlaneFrame | null, referenceSpace: XRReferenceSpace | null, head: { x: number; y: number; z: number }): readonly Surface[];
  /**
   * Drops everything read, so the next read works every surface out afresh. For when the
   * planes have not changed but where they are has: the viewer recentring the headset moves
   * the origin under every one of them.
   */
  forget(): void;
}

export function createPlaneReader(): PlaneReader {
  /** Each plane read so far: its surface, and its `lastChangedTime` when that was worked out. */
  let read = new Map<XRPlane, { changed: number; surface: Surface }>();
  let readIn: XRReferenceSpace | null = null;
  let surfaces = NO_SURFACES;

  function forget(): void {
    read = new Map();
    readIn = null;
    surfaces = NO_SURFACES;
  }

  return {
    forget,
    read(frame, referenceSpace, head) {
      const planes = frame?.detectedPlanes;
      if (!frame || !planes || planes.size === 0 || !referenceSpace) {
        forget();
        return surfaces;
      }
      // In another reference space the same planes are somewhere else: nothing read holds.
      if (referenceSpace !== readIn) read = new Map();
      const isCurrent = (plane: XRPlane) => read.get(plane)?.changed === plane.lastChangedTime;
      if (referenceSpace === readIn && planes.size === read.size && [...planes].every(isCurrent)) return surfaces;

      const nowRead = new Map<XRPlane, { changed: number; surface: Surface }>();
      for (const plane of planes) {
        // A plane that has not changed keeps its surface, and with it the way it was turned
        // when it was read: the viewer has moved since, and a tabletop read from above must
        // not turn over because they have sat down and some other plane has changed.
        const kept = isCurrent(plane) ? read.get(plane) : undefined;
        if (kept) {
          nowRead.set(plane, kept);
          continue;
        }
        // The headset can know of a plane and not, this frame, where it is. Left out of the
        // map, it is asked for again on the next frame.
        const pose = frame.getPose(plane.planeSpace, referenceSpace);
        if (!pose) continue;
        const surface = surfaceFromPlane(pose.transform.matrix, plane.polygon, [head.x, head.y, head.z]);
        nowRead.set(plane, { changed: plane.lastChangedTime, surface });
      }
      read = nowRead;
      readIn = referenceSpace;
      surfaces = largestSurfaces([...nowRead.values()].map((entry) => entry.surface));
      return surfaces;
    },
  };
}
