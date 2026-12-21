import * as THREE from "three";
import { VRButton } from "three/addons/webxr/VRButton.js";
import { silentFrame, type AudioFrame, type PresetMessage } from "../protocol/protocol";
import { parseConfig } from "./config";
import { EMPTY_PADS, actionsFor, keyAction, snapshotPads, type Action } from "./controls";
import { createDome } from "./dome";
import { createHud } from "./hud";
import { connectLink } from "./link";
import { enableDragLook } from "./look";
import { createCopyMilkdrop, createSharedMilkdrop } from "./milkdrop";

const FPS_REFRESH_MS = 500;

const config = parseConfig(location.search);
const canvas = document.querySelector<HTMLCanvasElement>("#view")!;
const statusLine = document.querySelector<HTMLElement>("#status")!;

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
const dome = createDome(milkdrop.texture, config.tilesAcross, config.tilesDown);
scene.add(dome.mesh);
const hud = createHud(config.showHud);
camera.add(hud.mesh);
enableDragLook(canvas, camera);

const silence = silentFrame();
let audio: AudioFrame = silence;
let pendingPreset: PresetMessage | null = null;
let presetName = "Waiting for a preset";
let relayConnected = false;
let sourceConnected = false;

function linkStatus(): string {
  if (!relayConnected) return "Relay not reachable";
  if (!sourceConnected) return "Waiting for Cider";
  return "Live from Cider";
}

function showStatus() {
  statusLine.textContent = `${linkStatus()} · ${presetName}`;
}

const link = connectLink({
  onAudio: (frame) => {
    audio = frame;
  },
  onPreset: (message) => {
    pendingPreset = message;
  },
  onSource: (connected) => {
    sourceConnected = connected;
    if (!connected) audio = silence;
    showStatus();
  },
  onRelay: (connected) => {
    relayConnected = connected;
    showStatus();
  },
});

function perform(action: Action) {
  if (action === "toggleHud") hud.togglePinned();
  else link.sendIntent(action);
}

function applyPendingPreset(now: number) {
  if (!pendingPreset) return;
  const { name, blend, preset } = pendingPreset;
  pendingPreset = null;
  milkdrop.load(preset, blend);
  presetName = name;
  hud.flash(now);
  showStatus();
}

let previousPads = EMPTY_PADS;
let framesSinceRefresh = 0;
let lastRefresh = performance.now();
let framesPerSecond = 0;

function measureFrameRate(now: number) {
  framesSinceRefresh += 1;
  const elapsed = now - lastRefresh;
  if (elapsed < FPS_REFRESH_MS) return;
  framesPerSecond = Math.round((framesSinceRefresh * 1000) / elapsed);
  framesSinceRefresh = 0;
  lastRefresh = now;
  // Readable over remote debugging, where the in-headset panel cannot be seen.
  statusLine.dataset.fps = String(framesPerSecond);
  statusLine.dataset.presenting = String(renderer.xr.isPresenting);
}

function hudDetail(): string {
  const mode = config.copyMode ? "copy" : "shared";
  return `${linkStatus()} · ${framesPerSecond} fps · ${config.resolution}px ${mode}`;
}

renderer.setAnimationLoop(() => {
  const now = performance.now();
  const session = renderer.xr.getSession();
  const pads = session ? snapshotPads(session.inputSources) : EMPTY_PADS;
  actionsFor(previousPads, pads).forEach(perform);
  previousPads = pads;

  applyPendingPreset(now);
  milkdrop.render(audio);
  measureFrameRate(now);
  dome.follow(camera);
  hud.update(now, { title: presetName, detail: hudDetail() });
  renderer.render(scene, camera);
});

window.addEventListener("keydown", (event) => {
  const action = keyAction(event.key);
  if (action) perform(action);
});

window.addEventListener("resize", () => {
  if (renderer.xr.isPresenting) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

showStatus();

