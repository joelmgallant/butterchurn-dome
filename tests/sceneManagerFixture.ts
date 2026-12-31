import * as THREE from "three";
import { createSceneManager } from "../src/web/sceneManager";
import type { SwarmScene } from "../src/web/scenes/swarm";
import type { DomeScene, FormationName, FrameInfo, SceneName } from "../src/web/scenes/types";

/** What the scene manager's tests are set up with: a manager over fake scenes and a fake swarm that record what they are asked. */

export const frame = (delta: number): FrameInfo => ({
  seconds: 0,
  delta,
  levels: { bass: 1, mid: 1, treble: 1 },
  head: new THREE.Vector3(),
  forward: new THREE.Vector3(0, 0, -1),
  room: 0,
  surfaces: [],
  depth: null,
});

export function setUp(initial: SceneName) {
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
