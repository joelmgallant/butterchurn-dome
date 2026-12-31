/**
 * The real room's flat surfaces as the swarm uses them: rectangles in world space. Pure maths
 * from what the headset reports for a plane (a pose and a polygon) to a rectangle, so it is
 * tested without a headset.
 */

/** The most surfaces the swarm's shader checks each point against. */
export const MAX_SURFACES = 16;

export type Vector = readonly [number, number, number];

export interface Surface {
  /** The middle of the rectangle, in world space, in metres. */
  centre: Vector;
  /** Unit length, pointing into the room: the side the viewer is on. */
  normal: Vector;
  /** Unit length, lying in the surface. */
  across: Vector;
  /** Unit length, lying in the surface, at right angles to `across`. */
  up: Vector;
  /** Half the rectangle's size along `across`, in metres. */
  halfAcross: number;
  /** Half the rectangle's size along `up`, in metres. */
  halfUp: number;
}

export function dot(one: Vector, other: Vector): number {
  return one[0] * other[0] + one[1] * other[1] + one[2] * other[2];
}

function unit(vector: Vector): Vector {
  const length = Math.hypot(...vector) || 1;
  return [vector[0] / length, vector[1] / length, vector[2] / length];
}

/** The bounding rectangle of a plane's polygon, in the plane's own space (its y is 0). */
export function polygonBounds(polygon: readonly { x: number; z: number }[]): {
  centreX: number;
  centreZ: number;
  halfX: number;
  halfZ: number;
} {
  if (polygon.length === 0) return { centreX: 0, centreZ: 0, halfX: 0, halfZ: 0 };
  const acrosses = polygon.map((corner) => corner.x);
  const depths = polygon.map((corner) => corner.z);
  const [leastX, mostX] = [Math.min(...acrosses), Math.max(...acrosses)];
  const [leastZ, mostZ] = [Math.min(...depths), Math.max(...depths)];
  return { centreX: (leastX + mostX) / 2, centreZ: (leastZ + mostZ) / 2, halfX: (mostX - leastX) / 2, halfZ: (mostZ - leastZ) / 2 };
}

/**
 * A surface from a plane's pose (a column-major 4x4, as XRRigidTransform.matrix) and polygon.
 * The plane lies in its own x and z, and its own y is its normal; which way that normal points
 * is whatever the headset says, so it is not trusted. The viewer is always on the room side of
 * a floor, a wall or a ceiling, and above a table: the surface is turned to face the head.
 */
export function surfaceFromPlane(
  poseMatrix: ArrayLike<number>,
  polygon: readonly { x: number; z: number }[],
  head: Vector,
): Surface {
  const column = (index: number): Vector => [poseMatrix[index * 4], poseMatrix[index * 4 + 1], poseMatrix[index * 4 + 2]];
  const [ownX, ownY, ownZ, origin] = [column(0), column(1), column(2), column(3)];
  const bounds = polygonBounds(polygon);
  const centreAlong = (axis: number) => origin[axis] + ownX[axis] * bounds.centreX + ownZ[axis] * bounds.centreZ;
  const centre: Vector = [centreAlong(0), centreAlong(1), centreAlong(2)];
  const ownNormal = unit(ownY);
  const towardsHead: Vector = [head[0] - centre[0], head[1] - centre[1], head[2] - centre[2]];
  const facesHead = dot(ownNormal, towardsHead) >= 0;
  return {
    centre,
    normal: facesHead ? ownNormal : [-ownNormal[0], -ownNormal[1], -ownNormal[2]],
    across: unit(ownX),
    up: unit(ownZ),
    halfAcross: bounds.halfX,
    halfUp: bounds.halfZ,
  };
}

/** The largest surfaces by area, largest first: the ones a point is most likely to reach. */
export function largestSurfaces(surfaces: readonly Surface[], limit: number = MAX_SURFACES): Surface[] {
  const area = (surface: Surface) => surface.halfAcross * surface.halfUp;
  return [...surfaces].sort((one, other) => area(other) - area(one)).slice(0, limit);
}
