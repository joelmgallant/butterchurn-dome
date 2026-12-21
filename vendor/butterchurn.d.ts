/** Types for the vendored build of the Butterchurn fork (see vendor/README.md). */
export interface ButterchurnOptions {
  width: number;
  height: number;
  pixelRatio?: number;
  textureRatio?: number;
  meshWidth?: number;
  meshHeight?: number;
  /** Fork addition: draw with this WebGL2 context and expose the frame as a texture. */
  gl?: WebGL2RenderingContext;
}

export interface ButterchurnAudioLevels {
  timeByteArray: Uint8Array;
  timeByteArrayL: Uint8Array;
  timeByteArrayR: Uint8Array;
}

export interface ButterchurnVisualizer {
  /** Null in shared-context mode. */
  internalCanvas: OffscreenCanvas | HTMLCanvasElement | null;
  loadPreset(preset: unknown, blendSeconds: number): Promise<void>;
  render(options?: { audioLevels?: ButterchurnAudioLevels }): void;
  setRendererSize(width: number, height: number): void;
  /** Fork addition: null unless created with `gl`. */
  getOutputTexture(): WebGLTexture | null;
}

declare const butterchurn: {
  createVisualizer(
    audioContext: AudioContext | null,
    canvas: HTMLCanvasElement | null,
    options: ButterchurnOptions,
  ): ButterchurnVisualizer;
};

export default butterchurn;
