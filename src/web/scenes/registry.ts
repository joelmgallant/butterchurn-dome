import { createDomeScene } from "./dome";
import { createShardsScene } from "./shards";
import { createTerrainScene } from "./terrain";
import { createTunnelScene } from "./tunnel";
import type { FormationName, SceneFactory, SceneName } from "./types";

/** The scenes that are not the swarm: its formations share one scene, made by createSwarmScene. */
export type StandaloneSceneName = Exclude<SceneName, FormationName>;

/** One line per scene. The type makes a scene name without a factory a compile error. */
const FACTORIES: Record<StandaloneSceneName, SceneFactory> = {
  dome: createDomeScene,
  tunnel: createTunnelScene,
  shards: createShardsScene,
  terrain: createTerrainScene,
};

export function sceneFactory(name: StandaloneSceneName): SceneFactory {
  return FACTORIES[name];
}
