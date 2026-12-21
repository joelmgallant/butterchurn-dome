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
}

export const DEFAULT_CONFIG: Readonly<Config> = Object.freeze({
  // Measured on a Quest 3: 2048 dips under 90 fps, 1536 holds it on all but the heaviest presets.
  resolution: 1536,
  tilesAcross: 4,
  tilesDown: 2,
  copyMode: false,
  showHud: false,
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

export function parseConfig(search: string): Config {
  const params = new URLSearchParams(search);
  return {
    resolution: readResolution(params.get("res")),
    ...readTiles(params.get("tiles")),
    copyMode: params.get("copy") === "1",
    showHud: params.get("hud") === "1",
  };
}
