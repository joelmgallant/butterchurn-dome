import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { horizontalForward } from "../src/web/facing";

describe("horizontalForward", () => {
  it("keeps a level direction as it is", () => {
    expect(horizontalForward(new THREE.Vector3(1, 0, 0)).toArray()).toEqual([1, 0, 0]);
  });

  it("flattens a direction that looks up or down and keeps it one unit long", () => {
    const forward = horizontalForward(new THREE.Vector3(0, 0.8, -0.6));
    expect(forward.x).toBeCloseTo(0);
    expect(forward.y).toBe(0);
    expect(forward.z).toBeCloseTo(-1);
    const sideways = horizontalForward(new THREE.Vector3(3, -4, 3));
    expect(sideways.y).toBe(0);
    expect(sideways.length()).toBeCloseTo(1);
    expect(sideways.x).toBeCloseTo(sideways.z);
  });

  it("falls back to straight ahead when the viewer looks straight up or down", () => {
    expect(horizontalForward(new THREE.Vector3(0, 1, 0)).toArray()).toEqual([0, 0, -1]);
    expect(horizontalForward(new THREE.Vector3(0, -1, 0)).toArray()).toEqual([0, 0, -1]);
    expect(horizontalForward(new THREE.Vector3(1e-9, 1, 0)).toArray()).toEqual([0, 0, -1]);
  });

  it("falls back the same way for a direction that is not a number", () => {
    expect(horizontalForward(new THREE.Vector3(Number.NaN, 0, 0)).toArray()).toEqual([0, 0, -1]);
  });

  it("writes into the vector it is handed, so a frame loop allocates nothing", () => {
    const target = new THREE.Vector3();
    expect(horizontalForward(new THREE.Vector3(0, 0, 2), target)).toBe(target);
    expect(target.toArray()).toEqual([0, 0, 1]);
  });

  it("leaves the direction it was given untouched", () => {
    const direction = new THREE.Vector3(0, 0.8, -0.6);
    horizontalForward(direction);
    expect(direction.toArray()).toEqual([0, 0.8, -0.6]);
  });
});
