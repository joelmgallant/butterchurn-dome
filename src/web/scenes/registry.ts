import { createDomeScene } from "./dome";
import { createParticlesScene } from "./particles";
import { createShardsScene } from "./shards";
import { createTerrainScene } from "./terrain";
import { createTunnelScene } from "./tunnel";
import type { SceneFactory, SceneName } from "./types";

/** One line per scene. */
const FACTORIES: Partial<Record<SceneName, SceneFactory>> = {
  dome: createDomeScene,
  tunnel: createTunnelScene,
  particles: createParticlesScene,
  shards: createShardsScene,
  terrain: createTerrainScene,
};

/**
 * The factory for a scene. A scene that is not built yet shows the dome under its own name,
 * so every name can already be started in and stepped through.
 */
export function sceneFactory(name: SceneName): SceneFactory {
  return FACTORIES[name] ?? createDomeScene;
}
