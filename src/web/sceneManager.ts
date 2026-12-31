import type * as THREE from "three";
import { brightness, eventForTrack, idleAt, reduce, type TransitionEvent } from "./sceneTransition";
import type { SwarmScene } from "./scenes/swarm";
import { isFormationName, type DomeScene, type FormationName, type FrameInfo, type SceneName } from "./scenes/types";

export * from "./sceneTransition";

export interface SceneManagerOptions {
  /** Where the scene being drawn is attached. */
  root: THREE.Object3D;
  initial: SceneName;
  /** Move to the next scene when the song changes. */
  autoScene: boolean;
  /** Builds any scene but the swarm. */
  createScene(name: Exclude<SceneName, FormationName>): DomeScene;
  /** Builds the swarm: the one scene behind every formation name. */
  createSwarm(): SwarmScene;
  /** Called with the starting scene, and again each time another is swapped in. */
  onSceneChange(name: SceneName): void;
}

/**
 * Applies the state machine to the scene graph. Scenes are built on first use and kept, so
 * later switches are instant, and only the current one is attached: one scene drawn at a time.
 */
export function createSceneManager(options: SceneManagerOptions) {
  const { root, initial, autoScene, createScene, createSwarm, onSceneChange } = options;
  const built = new Map<SceneName, DomeScene>();
  let swarm: SwarmScene | null = null;

  /** The scene to attach for a name. Only ever asked for a scene that is not attached. */
  function sceneNamed(name: SceneName): DomeScene {
    if (isFormationName(name)) {
      swarm ??= createSwarm();
      // Out of sight, the swarm takes the formation at once: it flows only while it is drawn.
      swarm.shiftTo(name);
      return swarm;
    }
    const existing = built.get(name);
    if (existing) return existing;
    const scene = createScene(name);
    built.set(name, scene);
    return scene;
  }

  let state = idleAt(initial);
  // Set by a swap. The frame that draws a scene for the first time builds it and compiles its
  // shader, and can take many times a normal frame; that time arrives as the next frame's
  // delta. Counted as fade, it would bring the scene in half lit or all at once, so it is dropped.
  let justSwapped = false;
  let attached = sceneNamed(initial);
  root.add(attached.object);
  onSceneChange(initial);

  function apply(event: TransitionEvent) {
    const previous = state.current;
    state = reduce(state, event);
    if (state.current === previous) return;
    if (swarm && isFormationName(previous) && isFormationName(state.current)) {
      // The swarm stays attached and flows. Attaching it afresh would place it again.
      swarm.shiftTo(state.current);
      onSceneChange(state.current);
      return;
    }
    root.remove(attached.object);
    attached = sceneNamed(state.current);
    root.add(attached.object);
    justSwapped = true;
    onSceneChange(state.current);
  }

  return {
    current: (): SceneName => state.current,
    brightness: (): number => brightness(state),
    /**
     * The formation showing with nothing else going on: no fade in either direction and no
     * shift running. Null otherwise. It is the only time the swarm may shift on its own.
     */
    restingFormation(): FormationName | null {
      if (state.phase !== "idle" || !isFormationName(state.current) || swarm?.isShifting()) return null;
      return state.current;
    },
    request: (scene: SceneName) => apply({ type: "request", scene }),
    next: () => apply({ type: "next" }),
    /**
     * Attaches the scene being drawn afresh, which is what its anchor watches for: on its next
     * update it is placed again from where the viewer is then. For when the viewer's pose has
     * jumped without a scene change, as it does when a headset session starts or ends.
     */
    placeAgain() {
      root.remove(attached.object);
      root.add(attached.object);
    },
    /** Call when the source reports a new song. */
    trackChanged() {
      const event = eventForTrack(autoScene);
      if (event) apply(event);
    },
    /** Call once per frame: moves any transition on, then updates the scene being drawn. */
    update(frame: FrameInfo) {
      if (justSwapped) justSwapped = false;
      else apply({ type: "tick", delta: frame.delta });
      attached.update(frame);
    },
  };
}

export type SceneManager = ReturnType<typeof createSceneManager>;
