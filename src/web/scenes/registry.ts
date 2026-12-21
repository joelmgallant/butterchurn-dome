import { createDomeScene } from "./dome";
import { createTerrainScene } from "./terrain";
import type { SceneFactory, SceneName } from "./types";

/** One line per scene. */
const FACTORIES: Partial<Record<SceneName, SceneFactory>> = {
  dome: createDomeScene,
  terrain: createTerrainScene,
};

/**
 * The factory for a scene. A scene that is not built yet shows the dome under its own name,
 * so every name can already be started in and stepped through.
 */
export function sceneFactory(name: SceneName): SceneFactory {
  return FACTORIES[name] ?? createDomeScene;
}
