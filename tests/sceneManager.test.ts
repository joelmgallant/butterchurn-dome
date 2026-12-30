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
import type { SwarmScene } from "../src/web/scenes/swarm";
import {
  FORMATION_NAMES,
  SCENE_NAMES,
  isFormationName,
  nextScene,
  type DomeScene,
  type FormationName,
  type FrameInfo,
  type SceneName,
} from "../src/web/scenes/types";

const tick = (delta: number): TransitionEvent => ({ type: "tick", delta });
const request = (scene: SceneName): TransitionEvent => ({ type: "request", scene });
const NEXT: TransitionEvent = { type: "next" };

function run(state: TransitionState, ...events: TransitionEvent[]): TransitionState {
  return events.reduce(reduce, state);
}

const LAST_SCENE = SCENE_NAMES[SCENE_NAMES.length - 1];

describe("nextScene", () => {
  it("lists the scenes in the order the next-scene control steps through them", () => {
    expect(SCENE_NAMES).toEqual([
      "dome",
      "tunnel",
      "shards",
      "terrain",
      "particles",
      "orb",
      "fountain",
      "vortex",
      "galaxy",
      "ribbons",
      "rain",
      "ring",
    ]);
  });

  it("ends with the swarm's formations, each of them a scene name", () => {
    expect(FORMATION_NAMES).toEqual(["particles", "orb", "fountain", "vortex", "galaxy", "ribbons", "rain", "ring"]);
    expect(SCENE_NAMES.slice(-FORMATION_NAMES.length)).toEqual([...FORMATION_NAMES]);
    expect(isFormationName("orb")).toBe(true);
    expect(isFormationName("dome")).toBe(false);
    expect(isFormationName("toString")).toBe(false);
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
    expect(run(idleAt("dome"), NEXT, NEXT)).toMatchObject({ current: "dome", target: "shards" });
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

describe("reduce between the swarm's formations", () => {
  const LAST_FORMATION = FORMATION_NAMES[FORMATION_NAMES.length - 1];

  it("steps from one formation to another at once, with no fade: the swarm flows instead", () => {
    const state = run(idleAt("particles"), request("fountain"));
    expect(state).toEqual(idleAt("fountain"));
    expect(brightness(state)).toBe(1);
    expect(run(idleAt("particles"), NEXT)).toEqual(idleAt("orb"));
    expect(run(idleAt("particles"), NEXT, NEXT)).toEqual(idleAt("fountain"));
  });

  it("fades into the swarm from any other scene", () => {
    const fading = run(idleAt("terrain"), NEXT, tick(FADE_SECONDS / 2));
    expect(fading).toMatchObject({ current: "terrain", target: "particles", phase: "fadingOut" });
    expect(brightness(fading)).toBeCloseTo(0.5);
    expect(run(fading, tick(1), tick(1))).toEqual(idleAt("particles"));
  });

  it("fades out of the swarm to any other scene", () => {
    const fading = run(idleAt(LAST_FORMATION), NEXT, tick(FADE_SECONDS / 2));
    expect(fading).toMatchObject({ current: LAST_FORMATION, target: "dome", phase: "fadingOut" });
    expect(brightness(fading)).toBeCloseTo(0.5);
    expect(run(idleAt("orb"), request("tunnel"))).toMatchObject({ current: "orb", target: "tunnel", phase: "fadingOut" });
  });

  it("arrives in the swarm at the latest formation asked for while fading out to it", () => {
    const state = run(idleAt("terrain"), NEXT, tick(0.2), NEXT);
    expect(state).toMatchObject({ current: "terrain", target: "orb", phase: "fadingOut" });
    expect(run(state, tick(1))).toMatchObject({ current: "orb", phase: "fadingIn" });
  });

  it("keeps fading in while the swarm flows to another formation", () => {
    const fadingIn = run(idleAt("terrain"), NEXT, tick(1), tick(0.1));
    expect(fadingIn).toMatchObject({ current: "particles", phase: "fadingIn" });
    const flowing = run(fadingIn, NEXT);
    expect(flowing).toMatchObject({ current: "orb", target: "orb", phase: "fadingIn" });
    expect(brightness(flowing)).toBeCloseTo(brightness(fadingIn));
  });

  it("turns a fade out of the swarm around, from its current brightness, when a formation is asked for", () => {
    const leaving = run(idleAt("orb"), request("dome"), tick(0.1));
    const back = run(leaving, request("vortex"));
    expect(back).toMatchObject({ current: "vortex", target: "vortex", phase: "fadingIn" });
    expect(brightness(back)).toBeCloseTo(0.8);
    expect(run(back, tick(1))).toEqual(idleAt("vortex"));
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
    const created: string[] = [];
    const updated: SceneName[] = [];
    const changes: SceneName[] = [];
    /** Every formation the swarm was asked for, and whether it was being drawn at the time. */
    const shifts: { formation: FormationName; attached: boolean }[] = [];
    /** What the fake swarm answers when asked whether a shift is running. */
    const swarmShifting = { now: false };
    const createScene = (name: SceneName): DomeScene => {
      created.push(name);
      return { name, object: new THREE.Object3D(), update: () => void updated.push(name), dispose: () => {} };
    };
    const createSwarm = (): SwarmScene => {
      created.push("swarm");
      const object = new THREE.Object3D();
      let formation: FormationName = "particles";
      return {
        isShifting: () => swarmShifting.now,
        get name() {
          return formation;
        },
        object,
        shiftTo(asked) {
          shifts.push({ formation: asked, attached: object.parent !== null });
          formation = asked;
        },
        update: () => void updated.push(formation),
        dispose: () => {},
      };
    };
    const manager = createSceneManager({
      root,
      initial,
      autoScene: true,
      createScene,
      createSwarm,
      onSceneChange: (name) => void changes.push(name),
    });
    return { root, created, updated, changes, shifts, swarmShifting, manager };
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
    expect(created).toEqual(["swarm"]);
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

  it("starts the swarm in the formation the page opens in, before it is drawn", () => {
    const { created, shifts, manager } = setUp("fountain");
    expect(created).toEqual(["swarm"]);
    expect(shifts).toEqual([{ formation: "fountain", attached: false }]);
    expect(manager.current()).toBe("fountain");
  });

  it("asks the swarm to shift between two formations: no swap, no curtain, and reported at once", () => {
    const { root, created, updated, changes, shifts, manager } = setUp("particles");
    const swarmObject = root.children[0];
    let timesAttached = 0;
    swarmObject.addEventListener("added", () => {
      timesAttached += 1;
    });
    manager.next();
    expect(manager.current()).toBe("orb");
    expect(manager.brightness()).toBe(1);
    expect(shifts[shifts.length - 1]).toEqual({ formation: "orb", attached: true });
    expect(changes).toEqual(["particles", "orb"]);
    manager.update(frame(0.25));
    expect(manager.brightness()).toBe(1);
    expect(root.children).toEqual([swarmObject]);
    // Attached afresh, the swarm would be placed again and jump: it must stay as it is.
    expect(timesAttached).toBe(0);
    expect(created).toEqual(["swarm"]);
    expect(updated).toEqual(["orb"]);
  });

  it("counts every frame of a flow: there is no swap whose stall would need dropping", () => {
    const { manager } = setUp("terrain");
    manager.next();
    manager.update(frame(0.5));
    manager.update(frame(4));
    expect(manager.current()).toBe("particles");
    expect(manager.brightness()).toBe(0);
    manager.next();
    manager.update(frame(0.25));
    expect(manager.current()).toBe("orb");
    expect(manager.brightness()).toBeCloseTo(0.5);
  });

  it("fades into the swarm, telling it the formation while it is still out of sight", () => {
    const { root, created, changes, shifts, manager } = setUp("terrain");
    manager.next();
    manager.update(frame(0.25));
    expect(manager.brightness()).toBeCloseTo(0.5);
    expect(created).toEqual(["terrain"]);
    manager.update(frame(0.25));
    expect(manager.current()).toBe("particles");
    expect(manager.brightness()).toBe(0);
    expect(created).toEqual(["terrain", "swarm"]);
    expect(shifts).toEqual([{ formation: "particles", attached: false }]);
    expect(root.children).toHaveLength(1);
    expect(changes).toEqual(["terrain", "particles"]);
  });

  it("fades out of the swarm and back into it at another formation, through black both times", () => {
    const { root, created, shifts, manager } = setUp("vortex");
    const swarmObject = root.children[0];
    manager.request("dome");
    manager.update(frame(0.25));
    expect(manager.current()).toBe("vortex");
    expect(manager.brightness()).toBeCloseTo(0.5);
    manager.update(frame(0.25));
    expect(manager.current()).toBe("dome");
    expect(root.children[0]).not.toBe(swarmObject);

    manager.update(frame(1));
    manager.update(frame(1));
    manager.request("orb");
    manager.update(frame(1));
    expect(manager.current()).toBe("orb");
    expect(root.children).toEqual([swarmObject]);
    expect(created).toEqual(["swarm", "dome"]);
    expect(shifts[shifts.length - 1]).toEqual({ formation: "orb", attached: false });
  });

  it("reports the formation at rest only when one is showing and nothing is changing", () => {
    const { swarmShifting, manager } = setUp("terrain");
    expect(manager.restingFormation()).toBeNull();
    manager.next();
    expect(manager.restingFormation()).toBeNull();
    manager.update(frame(0.5));
    manager.update(frame(0.5));
    // Swapped in and fading up from black: showing, but not at rest yet.
    expect(manager.current()).toBe("particles");
    expect(manager.restingFormation()).toBeNull();
    manager.update(frame(0.5));
    expect(manager.restingFormation()).toBe("particles");

    swarmShifting.now = true;
    expect(manager.restingFormation()).toBeNull();
    swarmShifting.now = false;
    manager.request("dome");
    expect(manager.restingFormation()).toBeNull();
  });
});
