import * as THREE from "three";
import { VRButton } from "three/addons/webxr/VRButton.js";
import { silentFrame, type AudioFrame, type PresetMessage } from "../protocol/protocol";
import { parseConfig } from "./config";
import { EMPTY_PADS, actionsFor, keyPressAction, snapshotPads, type Action } from "./controls";
import { createCurtain } from "./curtain";
import { createHud } from "./hud";
import { connectLink } from "./link";
import { enableDragLook } from "./look";
import { createCopyMilkdrop, createSharedMilkdrop } from "./milkdrop";
import { createSceneManager } from "./sceneManager";
import { sceneFactory } from "./scenes/registry";
import type { SceneInputs } from "./scenes/types";
import { createStatus } from "./status";
import { createWaveformHistory } from "./waveform";

const config = parseConfig(location.search);
const canvas = document.querySelector<HTMLCanvasElement>("#view")!;
const status = createStatus(document.querySelector<HTMLElement>("#status")!);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType("local");
document.body.appendChild(VRButton.createButton(renderer));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(80, window.innerWidth / window.innerHeight, 0.1, 100);
scene.add(camera);

const milkdrop = config.copyMode
  ? createCopyMilkdrop(config.resolution)
  : createSharedMilkdrop(renderer, config.resolution);
const waveformHistory = createWaveformHistory();
const sceneInputs: SceneInputs = { texture: milkdrop.texture, waveform: waveformHistory.texture };
const scenes = createSceneManager({
  root: scene,
  initial: config.scene,
  autoScene: config.autoScene,
  createScene: (name) => sceneFactory(name)(sceneInputs, config),
  onSceneChange: status.setScene,
});
const curtain = createCurtain();
camera.add(curtain.mesh);
const hud = createHud(config.showHud);
camera.add(hud.mesh);
enableDragLook(canvas, camera);

const silence = silentFrame();
let audio: AudioFrame = silence;
let pendingPreset: PresetMessage | null = null;

const link = connectLink({
  onAudio: (frame) => {
    audio = frame;
  },
  onPreset: (message) => {
    pendingPreset = message;
  },
  onTrack: scenes.trackChanged,
  onSource: (connected) => {
    if (!connected) audio = silence;
    status.setSource(connected);
  },
  onRelay: status.setRelay,
});

function perform(action: Action) {
  if (action === "toggleHud") hud.toggle();
  else if (action === "nextScene") scenes.next();
  else link.sendIntent(action);
}

function applyPendingPreset() {
  if (!pendingPreset) return;
  const { name, blend, preset } = pendingPreset;
  pendingPreset = null;
  milkdrop.load(preset, blend);
  status.setPreset(name);
}

function hudDetail(): string {
  const mode = config.copyMode ? "copy" : "shared";
  return `${status.linkStatus()} · ${status.framesPerSecond()} fps · ${config.resolution}px ${mode}`;
}

const pageStart = performance.now();
let previousFrame = pageStart;
let previousPads = EMPTY_PADS;
const head = new THREE.Vector3();

renderer.setAnimationLoop(() => {
  const now = performance.now();
  const delta = (now - previousFrame) / 1000;
  previousFrame = now;
  const session = renderer.xr.getSession();
  const pads = session ? snapshotPads(session.inputSources) : EMPTY_PADS;
  actionsFor(previousPads, pads).forEach(perform);
  previousPads = pads;

  applyPendingPreset();
  milkdrop.render(audio);
  waveformHistory.push(audio.mono);
  status.countFrame(now, renderer.xr.isPresenting);
  // While presenting, three.js moves this camera to the headset's pose, so it is the head either way.
  camera.getWorldPosition(head);
  scenes.update({ seconds: (now - pageStart) / 1000, delta, levels: milkdrop.levels(), head });
  curtain.setBrightness(scenes.brightness());
  hud.update({ title: status.presetName(), detail: hudDetail() });
  renderer.render(scene, camera);
});

window.addEventListener("keydown", (event) => {
  const action = keyPressAction(event);
  if (action) perform(action);
});

window.addEventListener("resize", () => {
  if (renderer.xr.isPresenting) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
