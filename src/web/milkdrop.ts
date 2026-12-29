import * as THREE from "three";
import butterchurn, { type ButterchurnVisualizer } from "../../vendor/butterchurn.js";
import type { AudioFrame } from "../protocol/protocol";
import { NEUTRAL_LEVELS, bandLevels } from "./levels";
import type { AudioLevels } from "./scenes/types";

export interface Milkdrop {
  /** The current MilkDrop frame, ready to sample in a three.js material. */
  readonly texture: THREE.Texture;
  /** Advance one frame from the given audio. */
  render(frame: AudioFrame): void;
  /** The band levels the preset reacted to in the last render. */
  levels(): AudioLevels;
  /** A preset Butterchurn cannot compile is logged and the current one keeps running. */
  load(preset: object, blendSeconds: number): void;
}

function sizeOptions(resolution: number) {
  return { width: resolution, height: resolution, pixelRatio: 1, textureRatio: 1 };
}

/**
 * Renders one frame and returns the levels it was drawn with. Both are Butterchurn calls, so
 * in shared mode the caller runs this whole function inside the state guard.
 */
function renderFrame(visualizer: ButterchurnVisualizer, frame: AudioFrame): AudioLevels {
  visualizer.render({
    audioLevels: { timeByteArray: frame.mono, timeByteArrayL: frame.left, timeByteArrayR: frame.right },
  });
  return bandLevels(visualizer.getAudioLevels());
}

/**
 * Presets carry both equation formats. The JavaScript one keeps every GL call of a load
 * synchronous, so in shared mode it all happens inside the state guard.
 */
function loadPreset(visualizer: ButterchurnVisualizer, preset: object, blendSeconds: number) {
  visualizer.loadPreset({ ...preset, useJS: true }, blendSeconds).catch((error: unknown) => {
    console.warn("[dome] preset failed to load", error);
  });
}

/**
 * Butterchurn leaves sampler objects bound to the texture units. three.js never binds
 * samplers, so resetState does not clear them, and a leftover one overrides the filtering of
 * whatever three.js binds to that unit next (a mipmap filter on a texture without mipmaps
 * samples as black).
 */
function unbindSamplers(gl: WebGL2RenderingContext, unitCount: number) {
  for (let unit = 0; unit < unitCount; unit++) gl.bindSampler(unit, null);
}

/**
 * Butterchurn and three.js draw with the same GL context here, and each caches the state it
 * set. Reset to GL defaults before Butterchurn runs and again after, then put back the render
 * target (the XR framebuffer while presenting), which resetState forgets.
 */
function withRawGl(renderer: THREE.WebGLRenderer, unitCount: number, draw: () => void) {
  const target = renderer.getRenderTarget();
  renderer.resetState();
  try {
    draw();
  } finally {
    unbindSamplers(renderer.getContext() as WebGL2RenderingContext, unitCount);
    renderer.resetState();
    renderer.setRenderTarget(target);
  }
}

/** Zero-copy mode: Butterchurn renders into a texture on three.js's own GL context. */
export function createSharedMilkdrop(renderer: THREE.WebGLRenderer, resolution: number): Milkdrop {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const unitCount: number = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS);
  const guarded = (draw: () => void) => withRawGl(renderer, unitCount, draw);
  let visualizer!: ButterchurnVisualizer;
  guarded(() => {
    visualizer = butterchurn.createVisualizer(null, null, { ...sizeOptions(resolution), gl });
  });
  const texture = new THREE.ExternalTexture(visualizer.getOutputTexture());
  let levels: AudioLevels = NEUTRAL_LEVELS;
  return {
    texture,
    render: (frame) =>
      guarded(() => {
        levels = renderFrame(visualizer, frame);
      }),
    levels: () => levels,
    load: (preset, blendSeconds) => guarded(() => loadPreset(visualizer, preset, blendSeconds)),
  };
}

/** Comparison mode: Butterchurn keeps its own context and its canvas is uploaded each frame. */
export function createCopyMilkdrop(resolution: number): Milkdrop {
  const visualizer = butterchurn.createVisualizer(null, null, sizeOptions(resolution));
  const texture = new THREE.CanvasTexture(visualizer.internalCanvas as OffscreenCanvas);
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  let levels: AudioLevels = NEUTRAL_LEVELS;
  return {
    texture,
    render(frame) {
      levels = renderFrame(visualizer, frame);
      texture.needsUpdate = true;
    },
    levels: () => levels,
    load: (preset, blendSeconds) => loadPreset(visualizer, preset, blendSeconds),
  };
}
