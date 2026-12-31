import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createAnchor, createFloorAnchor, facingYaw } from "../src/web/scenes/anchor";
import type { FrameInfo } from "../src/web/scenes/types";

function frameAt(seconds: number, head: THREE.Vector3, forward = new THREE.Vector3(0, 0, -1)): FrameInfo {
  return { seconds, delta: 1 / 90, levels: { bass: 1, mid: 1, treble: 1 }, head, forward, room: 0, surfaces: [], depth: null };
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

describe("facingYaw", () => {
  it("turns an object's own -z to the way the viewer faces", () => {
    for (const [x, z] of [[0, -1], [1, 0], [0, 1], [-1, 0], [Math.SQRT1_2, -Math.SQRT1_2]]) {
      const ahead = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(0, facingYaw({ x, z }), 0));
      expect(ahead.x).toBeCloseTo(x);
      expect(ahead.z).toBeCloseTo(z);
    }
  });
});

describe("createFloorAnchor", () => {
  /** Where a spot in the object's own space is in the room. */
  const inRoom = (object: THREE.Object3D, x: number, y: number, z: number) => {
    object.updateMatrixWorld(true);
    return object.localToWorld(new THREE.Vector3(x, y, z));
  };

  function placed(head: THREE.Vector3, forward?: THREE.Vector3) {
    const root = new THREE.Object3D();
    const object = new THREE.Object3D();
    const heights: number[] = [];
    const anchor = createFloorAnchor(object, (headHeight) => void heights.push(headHeight));
    root.add(object);
    anchor(frameAt(1, head, forward));
    return { root, object, anchor, heights };
  }

  it("puts the object's origin on the floor under the head, with its -z the way the viewer faces", () => {
    const { object } = placed(new THREE.Vector3(1, 1.6, 3), new THREE.Vector3(1, 0, 0));
    expect(object.position.toArray()).toEqual([1, 0, 3]);
    const twoAhead = inRoom(object, 0, 1.2, -2);
    expect(twoAhead.x).toBeCloseTo(3);
    expect(twoAhead.y).toBeCloseTo(1.2);
    expect(twoAhead.z).toBeCloseTo(3);
  });

  it("measures heights from the floor, and reports how high the head was", () => {
    const seated = placed(new THREE.Vector3(0, 1.1, 0));
    const standing = placed(new THREE.Vector3(0, 1.8, 0));
    expect(inRoom(seated.object, 0, 1.2, 0).y).toBeCloseTo(1.2);
    expect(inRoom(standing.object, 0, 1.2, 0).y).toBeCloseTo(1.2);
    expect(seated.heights).toEqual([1.1]);
    expect(standing.heights).toEqual([1.8]);
  });

  it("stays put while it is showing, though the viewer walks and turns", () => {
    const { object, anchor, heights } = placed(new THREE.Vector3(0, 1.6, 0));
    anchor(frameAt(1.01, new THREE.Vector3(0.5, 1.6, 0), new THREE.Vector3(1, 0, 0)));
    anchor(frameAt(9, new THREE.Vector3(2, 1.2, 2), new THREE.Vector3(0, 0, 1)));
    expect(object.position.toArray()).toEqual([0, 0, 0]);
    expect(inRoom(object, 0, 0, -2).z).toBeCloseTo(-2);
    expect(heights).toEqual([1.6]);
  });

  it("is placed again, from the new head and facing, each time the scene is swapped back in", () => {
    const { root, object, anchor, heights } = placed(new THREE.Vector3(0, 1.6, 0));
    root.remove(object);
    root.add(object);
    anchor(frameAt(2, new THREE.Vector3(1, 1.4, 1), new THREE.Vector3(0, 0, 1)));
    const twoAhead = inRoom(object, 0, 0, -2);
    expect(twoAhead.x).toBeCloseTo(1);
    expect(twoAhead.z).toBeCloseTo(3);
    expect(heights).toEqual([1.6, 1.4]);
  });
});
