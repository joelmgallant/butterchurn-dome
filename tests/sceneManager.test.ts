import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  FADE_SECONDS,
  brightness,
  createSceneManager,
  idleAt,
  reduce,
  type TransitionEvent,
  type TransitionState,
} from "../src/web/sceneManager";
import { SCENE_NAMES, nextScene, type DomeScene, type FrameInfo, type SceneName } from "../src/web/scenes/types";

const tick = (delta: number): TransitionEvent => ({ type: "tick", delta });
const request = (scene: SceneName): TransitionEvent => ({ type: "request", scene });
const NEXT: TransitionEvent = { type: "next" };

function run(state: TransitionState, ...events: TransitionEvent[]): TransitionState {
  return events.reduce(reduce, state);
}

const LAST_SCENE = SCENE_NAMES[SCENE_NAMES.length - 1];

describe("nextScene", () => {
  it("lists the scenes in the order the next-scene control steps through them", () => {
    expect(SCENE_NAMES).toEqual(["dome", "tunnel", "particles", "shards", "terrain", "orb", "fountain", "vortex"]);
  });

  it("steps from each scene to the one after it and wraps round from the last to the first", () => {
    SCENE_NAMES.forEach((name, index) => {
      expect(nextScene(name)).toBe(SCENE_NAMES[(index + 1) % SCENE_NAMES.length]);
    });
    expect(nextScene(LAST_SCENE)).toBe("dome");
  });
});

describe("reduce", () => {
  it("starts idle at full brightness", () => {
    const state = idleAt("dome");
    expect(state).toEqual({ current: "dome", target: "dome", phase: "idle", progress: 0 });
    expect(brightness(state)).toBe(1);
  });

  it("stays put on a tick while idle", () => {
    expect(run(idleAt("dome"), tick(10))).toEqual(idleAt("dome"));
  });

  it("ignores a request for the scene already showing", () => {
    expect(run(idleAt("dome"), request("dome"))).toEqual(idleAt("dome"));
  });

  it("fades out, swaps at black, and fades back in", () => {
    const fading = run(idleAt("dome"), request("tunnel"), tick(FADE_SECONDS / 2));
    expect(fading).toMatchObject({ current: "dome", target: "tunnel", phase: "fadingOut" });
    expect(brightness(fading)).toBeCloseTo(0.5);

    const black = run(fading, tick(FADE_SECONDS / 2));
    expect(black).toMatchObject({ current: "tunnel", target: "tunnel", phase: "fadingIn" });
    expect(brightness(black)).toBe(0);

    const returning = run(black, tick(FADE_SECONDS / 4));
    expect(returning).toMatchObject({ current: "tunnel", phase: "fadingIn" });
    expect(brightness(returning)).toBeCloseTo(0.25);

    expect(run(returning, tick(FADE_SECONDS))).toEqual(idleAt("tunnel"));
  });

  it("takes half a second each way", () => {
    expect(FADE_SECONDS).toBe(0.5);
  });

  it("treats next as a request for the scene after the target", () => {
    expect(run(idleAt(LAST_SCENE), NEXT)).toMatchObject({ current: LAST_SCENE, target: "dome", phase: "fadingOut" });
    expect(run(idleAt("dome"), NEXT, NEXT)).toMatchObject({ current: "dome", target: "particles" });
  });

  it("does not skip the swap or overshoot on a tick longer than the fade", () => {
    const black = run(idleAt("dome"), request("shards"), tick(60));
    expect(black).toEqual({ current: "shards", target: "shards", phase: "fadingIn", progress: 0 });
    expect(brightness(black)).toBe(0);
    expect(run(black, tick(60))).toEqual(idleAt("shards"));
  });

  it("replaces the target during the fade out instead of queueing", () => {
    const state = run(idleAt("dome"), request("tunnel"), tick(0.2), request("terrain"));
    expect(state).toMatchObject({ current: "dome", target: "terrain", phase: "fadingOut" });
    expect(brightness(state)).toBeCloseTo(0.6);
    expect(run(state, tick(1), tick(1))).toEqual(idleAt("terrain"));
  });

  it("turns a fade in around from its current brightness", () => {
    const fadingIn = run(idleAt("dome"), request("tunnel"), tick(1), tick(0.1));
    expect(brightness(fadingIn)).toBeCloseTo(0.2);

    const turned = run(fadingIn, request("particles"));
    expect(turned).toMatchObject({ current: "tunnel", target: "particles", phase: "fadingOut" });
    expect(brightness(turned)).toBeCloseTo(0.2);

    const black = run(turned, tick(0.1));
    expect(black).toMatchObject({ current: "particles", phase: "fadingIn" });
    expect(run(black, tick(1))).toEqual(idleAt("particles"));
  });

  it("ignores a request for the scene it is already fading in to", () => {
    const fadingIn = run(idleAt("dome"), request("tunnel"), tick(1), tick(0.1));
    expect(run(fadingIn, request("tunnel"))).toEqual(fadingIn);
  });

  it("turns a fade out around when the scene still showing is asked for again", () => {
    const state = run(idleAt("dome"), request("tunnel"), tick(0.1), request("dome"));
    expect(state).toMatchObject({ current: "dome", target: "dome", phase: "fadingIn" });
    expect(brightness(state)).toBeCloseTo(0.8);
    expect(run(state, tick(1))).toEqual(idleAt("dome"));
  });

  it("keeps brightness between 0 and 1 and ignores time running backwards", () => {
    const fading = run(idleAt("dome"), request("tunnel"), tick(0.1));
    expect(run(fading, tick(-5))).toEqual(fading);
    expect(run(fading, tick(Number.NaN))).toEqual(fading);
    for (const delta of [0, 0.01, 0.3, 0.5, 2]) {
      const value = brightness(run(fading, tick(delta)));
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });
});

describe("createSceneManager", () => {
  const frame = (delta: number): FrameInfo => ({
    seconds: 0,
    delta,
    levels: { bass: 1, mid: 1, treble: 1 },
    head: new THREE.Vector3(),
    forward: new THREE.Vector3(0, 0, -1),
    room: 0,
  });

  function setUp(initial: SceneName) {
    const root = new THREE.Object3D();
    const created: SceneName[] = [];
    const updated: SceneName[] = [];
    const changes: SceneName[] = [];
    const createScene = (name: SceneName): DomeScene => {
      created.push(name);
      return { name, object: new THREE.Object3D(), update: () => void updated.push(name), dispose: () => {} };
    };
    const manager = createSceneManager({
      root,
      initial,
      autoScene: true,
      createScene,
      onSceneChange: (name) => void changes.push(name),
    });
    return { root, created, updated, changes, manager };
  }

  it("attaches the starting scene and reports it", () => {
    const { root, created, changes, manager } = setUp("shards");
    expect(created).toEqual(["shards"]);
    expect(root.children).toHaveLength(1);
    expect(manager.current()).toBe("shards");
    expect(changes).toEqual(["shards"]);
    expect(manager.brightness()).toBe(1);
  });

  it("keeps exactly one scene attached and updates only that one", () => {
    const { root, created, updated, changes, manager } = setUp("dome");
    const domeObject = root.children[0];
    manager.next();
    manager.update(frame(0.25));
    expect(manager.current()).toBe("dome");
    expect(manager.brightness()).toBeCloseTo(0.5);
    expect(root.children).toEqual([domeObject]);
    expect(created).toEqual(["dome"]);

    manager.update(frame(0.25));
    expect(manager.current()).toBe("tunnel");
    expect(root.children).toHaveLength(1);
    expect(root.children[0]).not.toBe(domeObject);
    expect(created).toEqual(["dome", "tunnel"]);
    expect(changes).toEqual(["dome", "tunnel"]);
    expect(updated).toEqual(["dome", "tunnel"]);
  });

  it("can attach the scene being drawn afresh, so it is placed again where the viewer now is", () => {
    const { root, created, changes, manager } = setUp("orb");
    const orbObject = root.children[0];
    let timesAttached = 0;
    orbObject.addEventListener("added", () => {
      timesAttached += 1;
    });
    manager.placeAgain();
    expect(timesAttached).toBe(1);
    expect(root.children).toEqual([orbObject]);
    expect(created).toEqual(["orb"]);
    expect(changes).toEqual(["orb"]);
    expect(manager.brightness()).toBe(1);
  });

  it("places the scene that is showing, not the one being headed for, when asked mid-change", () => {
    const { root, manager } = setUp("dome");
    const domeObject = root.children[0];
    manager.next();
    manager.update(frame(0.25));
    manager.placeAgain();
    expect(root.children).toEqual([domeObject]);
    expect(manager.brightness()).toBeCloseTo(0.5);
  });

  it("creates each scene once and reuses it", () => {
    const { root, created, manager } = setUp("dome");
    const domeObject = root.children[0];
    manager.request("tunnel");
    manager.update(frame(1));
    manager.update(frame(1));
    manager.request("dome");
    manager.update(frame(1));
    expect(manager.current()).toBe("dome");
    expect(root.children).toEqual([domeObject]);
    expect(created).toEqual(["dome", "tunnel"]);
  });
});
