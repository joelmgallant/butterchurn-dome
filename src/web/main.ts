import * as THREE from "three";
import { silentFrame, type AudioFrame, type PresetMessage } from "../protocol/protocol";
import { autoShiftStep } from "./autoShift";
import { createBackdrop } from "./backdrop";
import { parseConfig } from "./config";
import { EMPTY_PADS, actionsFor, keyPressAction, snapshotPads, type Action } from "./controls";
import { createCurtain } from "./curtain";
import { horizontalForward } from "./facing";
import { createHud } from "./hud";
import { connectLink } from "./link";
import { enableDragLook } from "./look";
import { RESTING_MOMENT } from "./moment";
import { createCopyMilkdrop, createSharedMilkdrop } from "./milkdrop";
import { createRoomSense } from "./room/roomSense";
import { advanceRoomView, initialRoomView, toggleRoom } from "./roomView";
import { createSceneManager } from "./sceneManager";
import { sceneFactory } from "./scenes/registry";
import { createSwarmScene } from "./scenes/swarm";
import { streaksDrawn } from "./scenes/swarmStreaks";
import type { SceneInputs } from "./scenes/types";
import { backdropRoomAmount, createEnterButton, readyToPlaceAgain } from "./session";
import { createStatus } from "./status";
import { createWaveformHistory } from "./waveform";

const config = parseConfig(location.search);
/** Where the flat page's camera sits above the floor: about a standing viewer's eyes. */
const STANDING_EYE_HEIGHT_M = 1.6;

const canvas = document.querySelector<HTMLCanvasElement>("#view")!;
const status = createStatus(document.querySelector<HTMLElement>("#status")!);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
// The floor is at height 0, in the headset and (through the camera's height) on the flat page.
renderer.xr.setReferenceSpaceType("local-floor");
document.body.appendChild(createEnterButton(renderer, config));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(80, window.innerWidth / window.innerHeight, 0.1, 100);
// A headset session moves the camera to the viewer's pose; the flat page has no pose, so it stands in for one.
camera.position.y = STANDING_EYE_HEIGHT_M;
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
  createSwarm: () => createSwarmScene(sceneInputs, config),
  onSceneChange: status.setScene,
});
const backdrop = createBackdrop();
camera.add(backdrop.mesh);
const curtain = createCurtain();
camera.add(curtain.mesh);
const hud = createHud(config.showHud);
camera.add(hud.mesh);
enableDragLook(canvas, camera);

const roomSense = createRoomSense(renderer, config);
if (roomSense.fakeRoomOutline) scene.add(roomSense.fakeRoomOutline);
let roomView = initialRoomView(config.showRoom);
status.setRoom(roomView.showRoom);
status.setStreaks(streaksDrawn(config.streaks));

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
  else if (action === "toggleRoom") {
    roomView = toggleRoom(roomView);
    status.setRoom(roomView.showRoom);
  }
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
const looking = new THREE.Vector3();
const forward = new THREE.Vector3();
let moment = RESTING_MOMENT;
let wasPresenting = false;
let placementWaiting = false;

renderer.setAnimationLoop((_time, xrFrame?: XRFrame) => {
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
  horizontalForward(camera.getWorldDirection(looking), forward);
  // The toggle changes state in every kind of session, so the scenes behave the same everywhere;
  // only the backdrop knows whether there is a room to show.
  roomView = advanceRoomView(roomView, delta);
  const room = roomView.amount;
  const levels = milkdrop.levels();
  // At a big moment in the music the swarm shifts on its own, but only from one formation to
  // another: a shift never brings the swarm in or takes it away.
  const autoShift = autoShiftStep(moment, levels, delta, config.autoShift ? scenes.restingFormation() : null, Math.random);
  moment = autoShift.state;
  if (autoShift.shiftTo) scenes.request(autoShift.shiftTo);
  const sensed = roomSense.read();
  status.setRoomSense({ land: config.land, hide: config.hide, surfaces: sensed.surfaces.length, depthLive: sensed.depth !== null });
  scenes.update({ seconds: (now - pageStart) / 1000, delta, levels, head, forward, room, ...sensed });
  backdrop.setRoomAmount(backdropRoomAmount(renderer.xr.getEnvironmentBlendMode(), room));
  curtain.setBrightness(scenes.brightness());
  status.setCurtain(scenes.brightness() < 1);
  hud.update({ title: status.presetName(), detail: hudDetail() });
  renderer.render(scene, camera);
  // A scene is placed from the head when it is swapped in, and the starting scene was placed
  // from the flat page's camera. Entering the headset puts the head somewhere else entirely,
  // so the scene is placed again, and again on leaving, from wherever the camera was left.
  // Asked for here, after a frame has been drawn, because drawing is what moves the camera to
  // the frame's pose: the next update is the first to see it.
  const presenting = renderer.xr.isPresenting;
  if (presenting !== wasPresenting) placementWaiting = true;
  wasPresenting = presenting;
  const referenceSpace = renderer.xr.getReferenceSpace();
  const headTracked = Boolean(placementWaiting && referenceSpace && xrFrame?.getViewerPose(referenceSpace));
  if (readyToPlaceAgain({ waiting: placementWaiting, presenting, headTracked })) {
    placementWaiting = false;
    scenes.placeAgain();
  }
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
