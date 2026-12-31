import type * as THREE from "three";
import type { DepthView } from "../room/depthReader";
import type { Surface } from "../room/surfaces";

/**
 * The shapes the one swarm of points can take, in the order they are stepped through. Each is
 * still a scene name; the difference is that a step between two of them flows instead of fading.
 */
export const FORMATION_NAMES = ["particles", "orb", "fountain", "vortex", "galaxy", "ribbons", "rain", "ring"] as const;
export type FormationName = (typeof FORMATION_NAMES)[number];

export function isFormationName(value: unknown): value is FormationName {
  return (FORMATION_NAMES as readonly unknown[]).includes(value);
}

/** Every scene, in the order the next-scene control steps through them. */
export const SCENE_NAMES = ["dome", "tunnel", "shards", "terrain", ...FORMATION_NAMES] as const;
export type SceneName = (typeof SCENE_NAMES)[number];

export function isSceneName(value: unknown): value is SceneName {
  return (SCENE_NAMES as readonly unknown[]).includes(value);
}

/** The scene after this one, wrapping round. A song change takes the same step, so it is predictable. */
export function nextScene(name: SceneName): SceneName {
  return SCENE_NAMES[(SCENE_NAMES.indexOf(name) + 1) % SCENE_NAMES.length];
}

/** Forward motion can cause discomfort in VR, so the tunnel's scroll speed is the viewer's choice. */
export const TUNNEL_SPEEDS = ["slow", "fast", "still"] as const;
export type TunnelSpeed = (typeof TUNNEL_SPEEDS)[number];

/** Bass, mid and treble as Butterchurn's presets see them: each about 1.0 at average loudness. */
export interface AudioLevels {
  bass: number;
  mid: number;
  treble: number;
}

export interface SceneInputs {
  /** The live MilkDrop frame. */
  texture: THREE.Texture;
  /** Recent audio history, newest row first. */
  waveform: THREE.DataTexture;
}

export interface FrameInfo {
  /** Time since the page started. */
  seconds: number;
  /** Seconds since the last frame. */
  delta: number;
  levels: AudioLevels;
  /** Viewer position in world space. */
  head: THREE.Vector3;
  /** Horizontal unit vector the viewer is facing. */
  forward: THREE.Vector3;
  /** How much of the real room shows: 0 is full VR (black behind the scene), 1 is the room. */
  room: number;
  /** The real room's flat surfaces, in world space: [] whenever there is nothing to go on. */
  surfaces: readonly Surface[];
  /** The depth picture of the real room, or null whenever there is none. */
  depth: DepthView | null;
}

/**
 * One way of showing the MilkDrop frame. A scene owns its geometry and materials and nothing
 * else: it never reads the socket, the controllers or the URL, so it can be reused unchanged.
 */
export interface DomeScene {
  readonly name: SceneName;
  readonly object: THREE.Object3D;
  update(frame: FrameInfo): void;
  dispose(): void;
}

/** The page options a scene may need, handed over as plain values. */
export interface SceneSettings {
  tilesAcross: number;
  tilesDown: number;
  tunnelSpeed: TunnelSpeed;
  /** Whether the swarm may draw its fast points as streaks. */
  streaks: boolean;
  /** Whether the swarm's points splash where they reach one of the room's surfaces. */
  land: boolean;
  /** Whether the swarm's points are hidden behind real objects. */
  hide: boolean;
}

export type SceneFactory = (inputs: SceneInputs, settings: SceneSettings) => DomeScene;

/**
 * Scenes keep every renderOrder below this. The fade curtain draws at it and the info panel
 * just above, so both always land on top of whatever the scene drew.
 */
export const OVERLAY_RENDER_ORDER = 1000;
