import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  brightness,
  createSceneManager,
  eventForTrack,
  idleAt,
  reduce,
  type TransitionEvent,
  type TransitionState,
} from "../src/web/sceneManager";
import type { DomeScene, FrameInfo, SceneName } from "../src/web/scenes/types";

const tick = (delta: number): TransitionEvent => ({ type: "tick", delta });
const NEXT: TransitionEvent = { type: "next" };
const TRACK = eventForTrack(true)!;

function run(state: TransitionState, ...events: TransitionEvent[]): TransitionState {
  return events.reduce(reduce, state);
}

describe("eventForTrack", () => {
  it("takes the same step as the next-scene button when following song changes", () => {
    expect(eventForTrack(true)).toEqual(NEXT);
  });

  it("does nothing when the page was opened with auto=0", () => {
    expect(eventForTrack(false)).toBeNull();
  });

  it("starts a transition to the next scene from rest", () => {
    expect(run(idleAt("shards"), TRACK)).toMatchObject({ current: "shards", target: "terrain", phase: "fadingOut" });
  });

  it("replaces the target during a fade out instead of queueing a second transition", () => {
    const afterTrack = run(idleAt("dome"), NEXT, tick(0.2), TRACK);
    expect(afterTrack).toMatchObject({ current: "dome", target: "particles", phase: "fadingOut" });
    expect(brightness(afterTrack)).toBeCloseTo(0.6);
    // One swap, straight to the new target: the tunnel is never shown.
    expect(run(afterTrack, tick(1))).toMatchObject({ current: "particles", phase: "fadingIn" });
    expect(run(afterTrack, tick(1), tick(1))).toEqual(idleAt("particles"));
  });

  it("turns a fade in around when a track arrives during it", () => {
    const afterTrack = run(idleAt("dome"), NEXT, tick(1), tick(0.1), TRACK);
    expect(afterTrack).toMatchObject({ current: "tunnel", target: "particles", phase: "fadingOut" });
    expect(brightness(afterTrack)).toBeCloseTo(0.2);
  });
});

describe("a track change in the scene manager", () => {
  const frame = (delta: number): FrameInfo => ({
    seconds: 0,
    delta,
    levels: { bass: 1, mid: 1, treble: 1 },
    head: new THREE.Vector3(),
    forward: new THREE.Vector3(0, 0, -1),
    room: 0,
  });

  function setUp(autoScene: boolean) {
    const changes: SceneName[] = [];
    const createScene = (name: SceneName): DomeScene => ({
      name,
      object: new THREE.Object3D(),
      update: () => {},
      dispose: () => {},
    });
    const manager = createSceneManager({
      root: new THREE.Object3D(),
      initial: "dome",
      autoScene,
      createScene,
      onSceneChange: (name) => void changes.push(name),
    });
    return { changes, manager };
  }

  it("moves to the next scene", () => {
    const { changes, manager } = setUp(true);
    manager.trackChanged();
    manager.update(frame(1));
    // The frame after the swap is not counted as fade: see the scene manager.
    manager.update(frame(1));
    manager.update(frame(1));
    expect(manager.current()).toBe("tunnel");
    expect(manager.brightness()).toBe(1);
    expect(changes).toEqual(["dome", "tunnel"]);
  });

  it("does not count the stall of building a scene as fade-in", () => {
    const { manager } = setUp(true);
    manager.next();
    manager.update(frame(0.5));
    expect(manager.current()).toBe("tunnel");
    // The frame that drew the new scene for the first time took four seconds to build it.
    manager.update(frame(4));
    expect(manager.brightness()).toBe(0);
    manager.update(frame(0.25));
    expect(manager.brightness()).toBeCloseTo(0.5);
  });

  it("changes nothing when auto is off, and the button still works", () => {
    const { changes, manager } = setUp(false);
    manager.trackChanged();
    expect(manager.brightness()).toBe(1);
    manager.update(frame(1));
    manager.update(frame(1));
    expect(manager.current()).toBe("dome");
    expect(changes).toEqual(["dome"]);

    manager.next();
    manager.update(frame(1));
    expect(manager.current()).toBe("tunnel");
    expect(changes).toEqual(["dome", "tunnel"]);
  });
});
