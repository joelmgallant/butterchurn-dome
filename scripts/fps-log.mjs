// Logs the page's frame rate on the headset while it is presenting in VR, grouped by scene,
// by the swarm's formation, by whether streaks are on, by whether the room is showing, by what
// the swarm is doing with the room (landing, hiding, the surface count, live depth), and by
// preset. It reads the dome tabs over the Quest browser's debug port (never any other tab),
// takes each sample from whichever of them is presenting, and asks the relay for a new preset
// every few seconds so a run covers several.
//
//   npm run fps-log                 # 150 seconds of VR, among every dome tab it finds
//   npm run fps-log -- res=2048 90  # among tabs whose address contains "res=2048", 90 seconds
//
// Needs the headset linked (`dome headset`) and someone wearing it with Enter VR pressed.
import { execFileSync } from "node:child_process";
import WebSocket from "ws";
import { domeTabs, freshStatus, rowFor, sampleKey, watchedIndex } from "./fpsLogTabs.mjs";

const FRAGMENT = process.argv[2] ?? "localhost:7333";
const WANTED_SECONDS = Number(process.argv[3] ?? 150);
// 9222 is the usual debug port and another app on the Mac may already hold it.
const DEBUG_PORT = Number(process.env.DOME_DEBUG_PORT ?? 9222);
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
const tabs = domeTabs(await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`)).json(), FRAGMENT);
if (tabs.length === 0) throw new Error(`no headset tab whose address contains "${FRAGMENT}"`);

// A page from before the room-aware swarm has none of the room attributes: it neither lands nor hides.
const READ_STATUS = `(() => {
  const status = document.querySelector("#status");
  const { fps, presenting, scene, room, streaks, land, hide, surfaces, depth } = status.dataset;
  return {
    text: status.textContent, fps: Number(fps), presenting: presenting === "true", scene: scene ?? "dome",
    room: room ?? "off", streaks: streaks ?? "off",
    land: land ?? "off", hide: hide ?? "off", surfaces: Number(surfaces ?? 0), depth: depth ?? "none",
  };
})()`;

/**
 * Opens a tab's debugger. `ask` asks the page for its status line and does not wait: the
 * answer, when it comes, is kept with the time it came. A tab the browser has put to sleep
 * never answers, and must not hold the others up.
 */
async function watchTab(tab) {
  const debug = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    debug.on("open", resolve);
    debug.on("error", reject);
  });
  let asked = 0;
  let answer;
  debug.on("message", (data) => {
    const status = JSON.parse(data.toString()).result?.result?.value;
    if (status) answer = { status, at: Date.now() };
  });
  const ask = () => {
    if (debug.readyState !== WebSocket.OPEN) return;
    debug.send(JSON.stringify({ id: ++asked, method: "Runtime.evaluate", params: { expression: READ_STATUS, returnByValue: true } }));
  };
  return { url: tab.url, ask, status: () => freshStatus(answer, Date.now()), close: () => debug.close() };
}

// Every dome tab is watched, because stale ones pile up in the Quest browser and the first one
// found is often not the one being worn: each second's sample comes from whichever is presenting.
// A tab whose debugger cannot be opened (another tool is attached to it) is left out, not fatal.
const watched = (await Promise.all(tabs.map((tab) => watchTab(tab).catch(() => null)))).filter(Boolean);
if (watched.length === 0) throw new Error("no dome tab would let the debugger in");
const viewer = new WebSocket(RELAY);
await new Promise((resolve) => viewer.on("open", resolve));

console.error(`Watching ${watched.length} dome tab(s): ${watched.map((tab) => tab.url).join(", ")}. Waiting for VR...`);
const samplesByKey = new Map();
const secondsByTab = new Map();
let waited = 0;
let presentingSeconds = 0;
while (presentingSeconds < WANTED_SECONDS && waited < WAIT_FOR_VR_SECONDS) {
  watched.forEach((tab) => tab.ask());
  await wait(1000);
  const statuses = watched.map((tab) => tab.status());
  const index = watchedIndex(statuses);
  const sample = statuses[index];
  if (!sample?.presenting) {
    waited += 1;
    continue;
  }
  presentingSeconds += 1;
  secondsByTab.set(watched[index].url, (secondsByTab.get(watched[index].url) ?? 0) + 1);
  const key = sampleKey(sample);
  if (!samplesByKey.has(key)) samplesByKey.set(key, []);
  samplesByKey.get(key).push(sample.fps);
  if (presentingSeconds % NEXT_PRESET_EVERY === 0) viewer.send(JSON.stringify({ type: "intent", intent: "random" }));
}

const rows = [...samplesByKey.entries()].map(([key, samples]) => rowFor(key, samples));
const tabsLogged = Object.fromEntries(secondsByTab);
console.log(JSON.stringify({ tabs: tabsLogged, presentingSeconds, waitedForVrSeconds: waited, rows }, null, 1));
viewer.close();
watched.forEach((tab) => tab.close());
