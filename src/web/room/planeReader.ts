import { largestSurfaces, surfaceFromPlane, type Surface } from "./surfaces";

/**
 * Reads the flat surfaces the headset knows about (from the room setup done on it) into the
 * swarm's surfaces. They can take a few seconds to arrive after a session starts and they can
 * change, so the frame is asked every time; but the surfaces are worked out again only when the
 * set of planes or one plane's `lastChangedTime` has changed, which is rare.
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
}

export function createPlaneReader(): PlaneReader {
  /** Each plane read so far and its `lastChangedTime` when it was read. */
  let read = new Map<XRPlane, number>();
  let readIn: XRReferenceSpace | null = null;
  let surfaces = NO_SURFACES;

  function forget(): readonly Surface[] {
    read = new Map();
    readIn = null;
    surfaces = NO_SURFACES;
    return surfaces;
  }

  return {
    read(frame, referenceSpace, head) {
      const planes = frame?.detectedPlanes;
      if (!frame || !planes || planes.size === 0 || !referenceSpace) return forget();
      const unchanged =
        referenceSpace === readIn &&
        planes.size === read.size &&
        [...planes].every((plane) => read.get(plane) === plane.lastChangedTime);
      if (unchanged) return surfaces;

      const found: Surface[] = [];
      const nowRead = new Map<XRPlane, number>();
      for (const plane of planes) {
        // The headset can know of a plane and not, this frame, where it is.
        const pose = frame.getPose(plane.planeSpace, referenceSpace);
        if (!pose) continue;
        found.push(surfaceFromPlane(pose.transform.matrix, plane.polygon, [head.x, head.y, head.z]));
        nowRead.set(plane, plane.lastChangedTime);
      }
      // A plane left out for want of a pose is not in the map, so the next frame reads again.
      read = nowRead;
      readIn = referenceSpace;
      surfaces = largestSurfaces(found);
      return surfaces;
    },
  };
}
