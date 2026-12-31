import { TUNNEL_SPEEDS, isSceneName, type SceneName, type TunnelSpeed } from "./scenes/types";

/** Page options, set through the URL query. */
export interface Config {
  /** Butterchurn render size in pixels (square). */
  resolution: number;
  /** Mirrored copies of the frame around the horizon. Always even, so the dome has no seam. */
  tilesAcross: number;
  /** Mirrored copies from the top of the dome to the bottom. */
  tilesDown: number;
  /** Keep Butterchurn on its own GL context and upload its canvas each frame. */
  copyMode: boolean;
  /** Start with the info panel showing. */
  showHud: boolean;
  /** The scene the page starts in. */
  scene: SceneName;
  /** Move to the next scene when the song changes. */
  autoScene: boolean;
  /** How fast the tunnel scrolls towards the viewer. */
  tunnelSpeed: TunnelSpeed;
  /** Start with the real room showing behind the scene, where the headset can show it. */
  showRoom: boolean;
  /** Let the swarm shift to another formation on its own at a big moment in the music. */
  autoShift: boolean;
  /** Draw the swarm's fast points as streaks. The most expensive thing the swarm does. */
  streaks: boolean;
  /** Splash the swarm's points where they reach a real flat surface, while the room is showing. */
  land: boolean;
  /** Hide the swarm's points behind real objects, while the room is showing. */
  hide: boolean;
  /** On the flat page, stand a made-up room in for the headset's, so both can be checked without one. */
  fakeRoom: boolean;
}

export const DEFAULT_CONFIG: Readonly<Config> = Object.freeze({
  // Measured on a Quest 3: 2048 dips under 90 fps, 1536 holds it on all but the heaviest presets.
  resolution: 1536,
  tilesAcross: 4,
  tilesDown: 2,
  copyMode: false,
  showHud: false,
  scene: "dome",
  autoScene: true,
  tunnelSpeed: "slow",
  showRoom: false,
  autoShift: true,
  streaks: true,
  land: true,
  hide: true,
  fakeRoom: false,
});

const MIN_RESOLUTION = 512;
const MAX_RESOLUTION = 4096;
const MAX_TILES = 16;

function readResolution(value: string | null): number {
  const parsed = Number.parseInt(value ?? "", 10);
  if (!Number.isFinite(parsed)) return DEFAULT_CONFIG.resolution;
  return Math.min(MAX_RESOLUTION, Math.max(MIN_RESOLUTION, parsed));
}

function readTiles(value: string | null): Pick<Config, "tilesAcross" | "tilesDown"> {
  const match = /^(\d+)x(\d+)$/.exec(value ?? "");
  const across = Number(match?.[1]);
  const down = Number(match?.[2]);
  const valid = (count: number) => Number.isInteger(count) && count >= 1 && count <= MAX_TILES;
  if (!valid(across) || !valid(down)) {
    return { tilesAcross: DEFAULT_CONFIG.tilesAcross, tilesDown: DEFAULT_CONFIG.tilesDown };
  }
  return { tilesAcross: across + (across % 2), tilesDown: down };
}

function readScene(value: string | null): SceneName {
  return isSceneName(value) ? value : DEFAULT_CONFIG.scene;
}

function readTunnelSpeed(value: string | null): TunnelSpeed {
  const known = TUNNEL_SPEEDS.find((speed) => speed === value);
  return known ?? DEFAULT_CONFIG.tunnelSpeed;
}

export function parseConfig(search: string): Config {
  const params = new URLSearchParams(search);
  return {
    resolution: readResolution(params.get("res")),
    ...readTiles(params.get("tiles")),
    copyMode: params.get("copy") === "1",
    showHud: params.get("hud") === "1",
    scene: readScene(params.get("scene")),
    autoScene: params.get("auto") !== "0",
    tunnelSpeed: readTunnelSpeed(params.get("tunnel")),
    showRoom: params.get("room") === "1",
    autoShift: params.get("shift") !== "0",
    streaks: params.get("streaks") !== "0",
    land: params.get("land") !== "0",
    hide: params.get("hide") !== "0",
    fakeRoom: params.get("fakeroom") === "1",
  };
}
