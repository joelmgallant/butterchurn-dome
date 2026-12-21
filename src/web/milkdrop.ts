import * as THREE from "three";
import butterchurn, { type ButterchurnVisualizer } from "../../vendor/butterchurn.js";
import type { AudioFrame } from "../protocol/protocol";

export interface Milkdrop {
  /** The current MilkDrop frame, ready to sample in a three.js material. */
  readonly texture: THREE.Texture;
  /** Advance one frame from the given audio. */
  render(frame: AudioFrame): void;
  /** A preset Butterchurn cannot compile is logged and the current one keeps running. */
  load(preset: object, blendSeconds: number): void;
}

function sizeOptions(resolution: number) {
  return { width: resolution, height: resolution, pixelRatio: 1, textureRatio: 1 };
}

function renderFrame(visualizer: ButterchurnVisualizer, frame: AudioFrame) {
  visualizer.render({
    audioLevels: { timeByteArray: frame.mono, timeByteArrayL: frame.left, timeByteArrayR: frame.right },
  });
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
 * Butterchurn and three.js draw with the same GL context here, and each caches the state it
 * set. Reset to GL defaults before Butterchurn runs and again after, then put back the render
 * target (the XR framebuffer while presenting), which resetState forgets.
 */
function withRawGl(renderer: THREE.WebGLRenderer, draw: () => void) {
  const gl = renderer.getContext();
  const target = renderer.getRenderTarget();
  renderer.resetState();
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  try {
    draw();
  } finally {
    renderer.resetState();
    renderer.setRenderTarget(target);
  }
}

/** Zero-copy mode: Butterchurn renders into a texture on three.js's own GL context. */
export function createSharedMilkdrop(renderer: THREE.WebGLRenderer, resolution: number): Milkdrop {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  let visualizer!: ButterchurnVisualizer;
  withRawGl(renderer, () => {
    visualizer = butterchurn.createVisualizer(null, null, { ...sizeOptions(resolution), gl });
  });
  const texture = new THREE.ExternalTexture(visualizer.getOutputTexture());
  return {
    texture,
    render: (frame) => withRawGl(renderer, () => renderFrame(visualizer, frame)),
    load: (preset, blendSeconds) => withRawGl(renderer, () => loadPreset(visualizer, preset, blendSeconds)),
  };
}

/** Comparison mode: Butterchurn keeps its own context and its canvas is uploaded each frame. */
export function createCopyMilkdrop(resolution: number): Milkdrop {
  const visualizer = butterchurn.createVisualizer(null, null, sizeOptions(resolution));
  const texture = new THREE.CanvasTexture(visualizer.internalCanvas as OffscreenCanvas);
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  return {
    texture,
    render(frame) {
      renderFrame(visualizer, frame);
      texture.needsUpdate = true;
    },
    load: (preset, blendSeconds) => loadPreset(visualizer, preset, blendSeconds),
  };
}
