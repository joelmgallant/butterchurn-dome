import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createAnchor } from "../src/web/scenes/anchor";
import type { FrameInfo } from "../src/web/scenes/types";

function frameAt(seconds: number, head: THREE.Vector3): FrameInfo {
  return { seconds, delta: 1 / 90, levels: { bass: 1, mid: 1, treble: 1 }, head, forward: new THREE.Vector3(0, 0, -1), room: 0 };
}

describe("createAnchor", () => {
  it("centres the scene on the head the first time it is drawn", () => {
    const root = new THREE.Object3D();
    const object = new THREE.Object3D();
    const anchor = createAnchor(object);
    root.add(object);
    anchor(frameAt(1, new THREE.Vector3(1, 2, 3)));
    expect(object.position.toArray()).toEqual([1, 2, 3]);
  });

  it("stays put while it is showing, however long a frame takes", () => {
    const root = new THREE.Object3D();
    const object = new THREE.Object3D();
    const anchor = createAnchor(object);
    root.add(object);
    anchor(frameAt(1, new THREE.Vector3(0, 0, 0)));
    // The viewer has leaned half a metre, and a preset compile then stalls the page for seconds.
    anchor(frameAt(1.01, new THREE.Vector3(0.5, 0, 0)));
    anchor(frameAt(9, new THREE.Vector3(0.5, 0, 0)));
    expect(object.position.toArray()).toEqual([0, 0, 0]);
  });

  it("centres again each time the scene is swapped back in", () => {
    const root = new THREE.Object3D();
    const object = new THREE.Object3D();
    const anchor = createAnchor(object);
    root.add(object);
    anchor(frameAt(1, new THREE.Vector3(0, 0, 0)));
    root.remove(object);
    root.add(object);
    anchor(frameAt(2, new THREE.Vector3(0.5, 0, 0)));
    expect(object.position.toArray()).toEqual([0.5, 0, 0]);
  });

  it("can move a part of the scene while watching the whole scene being swapped in", () => {
    const root = new THREE.Object3D();
    const sceneObject = new THREE.Group();
    const ground = new THREE.Group();
    sceneObject.add(ground);
    const anchor = createAnchor(sceneObject, ground);
    root.add(sceneObject);
    anchor(frameAt(1, new THREE.Vector3(0, 1, 0)));
    anchor(frameAt(5, new THREE.Vector3(2, 1, 0)));
    expect(ground.position.toArray()).toEqual([0, 1, 0]);
    expect(sceneObject.position.toArray()).toEqual([0, 0, 0]);
    root.remove(sceneObject);
    root.add(sceneObject);
    anchor(frameAt(6, new THREE.Vector3(2, 1, 0)));
    expect(ground.position.toArray()).toEqual([2, 1, 0]);
  });
});
