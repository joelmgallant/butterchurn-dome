// Logs the page's frame rate on the headset while it is presenting in VR, grouped by scene,
// by whether the room is showing, and by preset.
// It reads the dome tab over the Quest browser's debug port (never any other tab) and asks
// the relay for a new preset every few seconds so a run covers several.
//
//   npm run fps-log                 # 150 seconds of VR, the first dome tab it finds
//   npm run fps-log -- res=2048 90  # the tab whose address contains "res=2048", 90 seconds
//
// Needs the headset linked (`dome headset`) and someone wearing it with Enter VR pressed.
import { execFileSync } from "node:child_process";
import WebSocket from "ws";

const FRAGMENT = process.argv[2] ?? "localhost:7333";
const WANTED_SECONDS = Number(process.argv[3] ?? 150);
const DEBUG_PORT = 9222;
const RELAY = "ws://127.0.0.1:7333/ws/viewer?v=1";
const WAIT_FOR_VR_SECONDS = 240;
const NEXT_PRESET_EVERY = 12;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function linkedHeadset() {
  const lines = execFileSync("adb", ["devices"], { encoding: "utf8" }).split("\n").slice(1);
  const devices = lines.filter((line) => line.endsWith("\tdevice")).map((line) => line.split("\t")[0]);
  if (devices.length === 0) throw new Error("no headset on ADB; run `dome headset` first");
  return devices.find((device) => device.includes(":")) ?? devices[0];
}

execFileSync("adb", ["-s", linkedHeadset(), "forward", `tcp:${DEBUG_PORT}`, "localabstract:chrome_devtools_remote"]);
await wait(1000);
const tabs = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`)).json();
const tab = tabs.find((candidate) => candidate.type === "page" && candidate.url.includes(FRAGMENT));
if (!tab) throw new Error(`no headset tab whose address contains "${FRAGMENT}"`);

const debug = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  debug.on("open", resolve);
  debug.on("error", reject);
});
let nextId = 1;
const pending = new Map();
debug.on("message", (data) => {
  const message = JSON.parse(data.toString());
  pending.get(message.id)?.(message.result?.result?.value);
});
const READ_STATUS = `(() => {
  const status = document.querySelector("#status");
  return { text: status.textContent, fps: Number(status.dataset.fps), presenting: status.dataset.presenting === "true", scene: status.dataset.scene ?? "dome", room: status.dataset.room ?? "off" };
})()`;
function readStatus() {
  return new Promise((resolve) => {
    const id = nextId++;
    pending.set(id, resolve);
    debug.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression: READ_STATUS, returnByValue: true } }));
  });
}

const viewer = new WebSocket(RELAY);
await new Promise((resolve) => viewer.on("open", resolve));

console.error(`Logging ${tab.url}. Waiting for VR...`);
const samplesByKey = new Map();
let waited = 0;
let presentingSeconds = 0;
while (presentingSeconds < WANTED_SECONDS && waited < WAIT_FOR_VR_SECONDS) {
  await wait(1000);
  const sample = await Promise.race([readStatus(), wait(3000)]);
  if (!sample?.presenting) {
    waited += 1;
    continue;
  }
  presentingSeconds += 1;
  const preset = sample.text.split(" · ").slice(1).join(" · ");
  const key = `${sample.scene}\t${sample.room}\t${preset}`;
  if (!samplesByKey.has(key)) samplesByKey.set(key, []);
  samplesByKey.get(key).push(sample.fps);
  if (presentingSeconds % NEXT_PRESET_EVERY === 0) viewer.send(JSON.stringify({ type: "intent", intent: "random" }));
}

// The first two samples of a preset cover its crossfade and shader compile.
const rows = [...samplesByKey.entries()].map(([key, all]) => {
  const [scene, room, preset] = key.split("\t");
  const settled = all.length > 3 ? all.slice(2) : all;
  const average = settled.reduce((sum, fps) => sum + fps, 0) / settled.length;
  return { scene, room, preset, seconds: all.length, min: Math.min(...settled), avg: Math.round(average), max: Math.max(...settled) };
});
console.log(JSON.stringify({ tab: tab.url, presentingSeconds, waitedForVrSeconds: waited, rows }, null, 1));
viewer.close();
debug.close();
