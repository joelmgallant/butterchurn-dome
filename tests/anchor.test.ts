import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createAnchor, createAnchorAhead } from "../src/web/scenes/anchor";
import type { FrameInfo } from "../src/web/scenes/types";

function frameAt(seconds: number, head: THREE.Vector3, forward = new THREE.Vector3(0, 0, -1)): FrameInfo {
  return { seconds, delta: 1 / 90, levels: { bass: 1, mid: 1, treble: 1 }, head, forward, room: 0 };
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

describe("createAnchorAhead", () => {
  const PLACEMENT = { distance: 2, height: 1.2 };

  it("puts the scene the given distance ahead of the head, the way the viewer faces", () => {
    const root = new THREE.Object3D();
    const object = new THREE.Object3D();
    const anchor = createAnchorAhead(object, PLACEMENT);
    root.add(object);
    anchor(frameAt(1, new THREE.Vector3(1, 1.6, 3), new THREE.Vector3(1, 0, 0)));
    expect(object.position.toArray()).toEqual([3, 1.2, 3]);
  });

  it("takes its height from the floor, not from the head", () => {
    const root = new THREE.Object3D();
    const seated = new THREE.Object3D();
    const standing = new THREE.Object3D();
    const anchorSeated = createAnchorAhead(seated, PLACEMENT);
    const anchorStanding = createAnchorAhead(standing, PLACEMENT);
    root.add(seated, standing);
    anchorSeated(frameAt(1, new THREE.Vector3(0, 1.1, 0)));
    anchorStanding(frameAt(1, new THREE.Vector3(0, 1.8, 0)));
    expect(seated.position.y).toBe(1.2);
    expect(standing.position.y).toBe(1.2);
  });

  it("stands on the floor at height 0", () => {
    const root = new THREE.Object3D();
    const object = new THREE.Object3D();
    const anchor = createAnchorAhead(object, { distance: 2, height: 0 });
    root.add(object);
    anchor(frameAt(1, new THREE.Vector3(0, 1.6, 0)));
    expect(object.position.toArray()).toEqual([0, 0, -2]);
  });

  it("stays put while it is showing, though the viewer walks and turns", () => {
    const root = new THREE.Object3D();
    const object = new THREE.Object3D();
    const anchor = createAnchorAhead(object, PLACEMENT);
    root.add(object);
    anchor(frameAt(1, new THREE.Vector3(0, 1.6, 0)));
    anchor(frameAt(1.01, new THREE.Vector3(0.5, 1.6, 0), new THREE.Vector3(1, 0, 0)));
    anchor(frameAt(9, new THREE.Vector3(2, 1.6, 2), new THREE.Vector3(0, 0, 1)));
    expect(object.position.toArray()).toEqual([0, 1.2, -2]);
  });

  it("is placed again, from the new head and facing, each time the scene is swapped back in", () => {
    const root = new THREE.Object3D();
    const object = new THREE.Object3D();
    const anchor = createAnchorAhead(object, PLACEMENT);
    root.add(object);
    anchor(frameAt(1, new THREE.Vector3(0, 1.6, 0)));
    root.remove(object);
    root.add(object);
    anchor(frameAt(2, new THREE.Vector3(1, 1.6, 1), new THREE.Vector3(0, 0, 1)));
    expect(object.position.toArray()).toEqual([1, 1.2, 3]);
  });
});
