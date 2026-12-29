import { createDomeScene } from "./dome";
import { createParticlesScene } from "./particles";
import { createShardsScene } from "./shards";
import { createTerrainScene } from "./terrain";
import { createTunnelScene } from "./tunnel";
import type { SceneFactory, SceneName } from "./types";

/** One line per scene. The type makes a scene name without a factory a compile error. */
const FACTORIES: Record<SceneName, SceneFactory> = {
  dome: createDomeScene,
  tunnel: createTunnelScene,
  particles: createParticlesScene,
  shards: createShardsScene,
  terrain: createTerrainScene,
};

export function sceneFactory(name: SceneName): SceneFactory {
  return FACTORIES[name];
}
