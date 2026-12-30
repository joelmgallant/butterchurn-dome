import { describe, expect, it } from "vitest";
import {
  FADE_SECONDS,
  brightness,
  idleAt,
  reduce,
  type TransitionEvent,
  type TransitionState,
} from "../src/web/sceneTransition";
import { FORMATION_NAMES, SCENE_NAMES, isFormationName, nextScene, type SceneName } from "../src/web/scenes/types";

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
