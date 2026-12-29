// Desktop end-to-end check. Starts a relay and the fake source on a spare port, opens the
// page in headless Chrome once per query string, and fails if the page logs an error, the
// picture is black, a next-preset request does not come back as a new preset, the page is
// not in the scene the query asks for, the room toggle is not where the query puts it or does
// not answer to R, or a next-scene request does not reach the next scene.
// Then it checks the scene change on a song change: with it and, under auto=0, without it.
//
//   npm run build && npm run check-page                       # every scene, shared and copy
//   npm run check-page -- "scene=tunnel" "scene=terrain&copy=1"
//
// Screenshots land in artifacts/ (not committed). Without a GPU, set DOME_SOFTWARE_GL=1.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import puppeteer from "puppeteer";

const PORT = process.env.CHECK_PORT ?? "7399";
const BASE = `http://127.0.0.1:${PORT}/`;
// The default views: every scene with the shared GL context, and again in copy mode, since a
// scene must work with both kinds of MilkDrop texture.
const NEW_SCENES = ["tunnel", "particles", "terrain", "shards", "orb", "fountain", "vortex"];
const SCENE_VIEWS = ["res=1024", ...NEW_SCENES.map((scene) => `res=1024&scene=${scene}`)];
// A third pass has the room switched on from the start. The flat page has no room to show,
// but the scenes are handed the same room amount as in a headset, so this draws the dome, the
// tunnel and the terrain through their see-through path and every other scene with it set.
const DEFAULT_QUERIES = [
  ...SCENE_VIEWS,
  ...SCENE_VIEWS.map((view) => `${view}&copy=1`),
  ...SCENE_VIEWS.map((view) => `${view}&room=1`),
];
const QUERIES = process.argv.slice(2).length > 0 ? process.argv.slice(2) : DEFAULT_QUERIES;
const GL_FLAGS = process.env.DOME_SOFTWARE_GL
  ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
  : ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"];
const SETTLE_MS = 4000;
// A scene change is half a second to black and half a second back; software rendering on a
// busy machine can take several times that, so the check polls up to this long, not a fixed wait.
const TRANSITION_TIMEOUT_MS = 10_000;
// The fake source announces a song every 45 seconds by default. The check asks for a short
// interval so it can watch one arrive, and opens its views with auto=0 so that those song
// changes cannot move the scene under a view that is checking something else.
const TRACK_SECONDS = 6;
// Kept in step with SCENE_NAMES in src/web/scenes/types.ts, which a plain script cannot import.
const SCENE_ORDER = ["dome", "tunnel", "particles", "shards", "terrain", "orb", "fountain", "vortex"];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Polls until the check passes; false when it still has not after the timeout. */
async function eventually(check, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return true;
    await wait(200);
  }
  return false;
}

// Run through node itself, not npx: killing an npx wrapper leaves the script it started running,
// and a relay left behind keeps the port, so the next check would talk to old code.
function startChild(script) {
  const child = spawn(process.execPath, ["--import", "tsx", script], { env: { ...process.env, PORT, TRACK_SECONDS: String(TRACK_SECONDS) }, stdio: "ignore" });
  return { stop: () => child.kill(), hasExited: () => child.exitCode !== null };
}

/**
 * Reads the picture right after a frame is drawn; true when under 1% of it is lit. It reads
 * the whole frame and looks at every fourth pixel each way: scenes such as the particle cloud
 * and the shards are black between their parts, so a handful of sample points could all miss a
 * picture that is there, and a stray lit pixel or a sliver should not count as a picture.
 */
const IS_BLACK = `new Promise((resolve) => requestAnimationFrame(() => {
  const gl = document.querySelector("#view").getContext("webgl2");
  const width = gl.drawingBufferWidth;
  const height = gl.drawingBufferHeight;
  const pixels = new Uint8Array(width * height * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  let lit = 0;
  let sampled = 0;
  for (let y = 0; y < height; y += 4) {
    for (let x = 0; x < width; x += 4) {
      const at = (y * width + x) * 4;
      sampled += 1;
      if (pixels[at] + pixels[at + 1] + pixels[at + 2] > 24) lit += 1;
    }
  }
  resolve(lit < sampled / 100);
}))`;

/** The scene a query starts in: an unknown or missing name means the dome. */
function startingScene(query) {
  const asked = new URLSearchParams(query).get("scene");
  return SCENE_ORDER.includes(asked) ? asked : "dome";
}

/** Opens the page and collects anything it logs as an error. */
async function openPage(browser, query) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  const problems = [];
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(`console: ${message.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
  await page.goto(`${BASE}?${query}`, { waitUntil: "load" });
  await wait(SETTLE_MS);
  const shownScene = () => page.$eval("#status", (element) => element.dataset.scene);
  const shownRoom = () => page.$eval("#status", (element) => element.dataset.room);
  return { page, problems, shownScene, shownRoom };
}

async function checkView(browser, query, index) {
  const pinned = new URLSearchParams(query).has("auto") ? query : `${query}&auto=0`;
  const { page, problems, shownScene, shownRoom } = await openPage(browser, pinned);
  const status = () => page.$eval("#status", (element) => element.textContent);
  const scene = startingScene(query);
  const screenshot = `artifacts/check-${index}-${scene}.png`;
  // Polled, like the scene change below: software rendering can take longer than any fixed wait
  // to draw its first lit frame or to load a preset. A dark preset lights too few of a point
  // scene's pixels to count, so one more preset is asked for before the picture is called
  // black: a scene that is broken is black on every preset and still fails.
  const isLit = () => eventually(async () => !(await page.evaluate(IS_BLACK)), TRANSITION_TIMEOUT_MS);
  let lit = await isLit();
  if (!lit) {
    await page.keyboard.press("n");
    lit = await isLit();
  }
  if (!lit) problems.push("the picture is black");
  const before = await status();
  await page.screenshot({ path: screenshot });
  await page.keyboard.press("n");
  const presetChanged = await eventually(async () => (await status()) !== before, TRANSITION_TIMEOUT_MS);
  const after = await status();
  if (!presetChanged) problems.push("pressing N did not change the preset");
  if (!after.startsWith("Live from Cider")) problems.push(`unexpected status: ${after}`);
  const sceneAtStart = await shownScene();
  if (sceneAtStart !== scene) problems.push(`expected scene ${scene}, the page reports ${sceneAtStart}`);
  const room = new URLSearchParams(query).get("room") === "1" ? "on" : "off";
  const roomAtStart = await shownRoom();
  if (roomAtStart !== room) problems.push(`expected the room ${room}, the page reports ${roomAtStart}`);
  // The key is held for a few repeats: a held toggle must flip once, not flicker back.
  await page.keyboard.down("r");
  for (let repeat = 0; repeat < 3; repeat++) await page.keyboard.down("r");
  await page.keyboard.up("r");
  const toggled = room === "on" ? "off" : "on";
  // Longer than the room's fade, so the picture is judged with the toggle fully over.
  await wait(SETTLE_MS / 4);
  const roomAfter = await shownRoom();
  if (roomAfter !== toggled) problems.push(`holding R should turn the room ${toggled}, the page reports ${roomAfter}`);
  const litAfterToggle = await eventually(async () => !(await page.evaluate(IS_BLACK)), TRANSITION_TIMEOUT_MS);
  if (!litAfterToggle) problems.push("the picture is black after the room toggle");
  const following = SCENE_ORDER[(SCENE_ORDER.indexOf(scene) + 1) % SCENE_ORDER.length];
  await page.keyboard.press("s");
  const arrived = await eventually(async () => (await shownScene()) === following, TRANSITION_TIMEOUT_MS);
  const sceneAfter = await shownScene();
  if (!arrived) problems.push(`pressing S should reach ${following}, the page reports ${sceneAfter}`);
  const litAgain = await eventually(async () => !(await page.evaluate(IS_BLACK)), TRANSITION_TIMEOUT_MS);
  if (!litAgain) problems.push("the picture is black after the scene change");
  await page.close();
  return { query, scene, sceneAfter, room, roomAfter, screenshot, status: after, problems };
}

/** A song change moves an ordinary page on from its first scene and leaves an auto=0 page alone. */
async function checkSongChange(browser) {
  const songWaitMs = TRACK_SECONDS * 1000 + TRANSITION_TIMEOUT_MS;
  const following = await openPage(browser, "res=512");
  const moved = await eventually(async () => (await following.shownScene()) !== "dome", songWaitMs);
  if (!moved) following.problems.push("a song change did not move the page to the next scene");
  await following.page.close();
  const pinned = await openPage(browser, "res=512&auto=0");
  // Long enough for at least one song change to arrive and for a scene change to have finished.
  await wait(songWaitMs);
  const sceneAfter = await pinned.shownScene();
  if (sceneAfter !== "dome") pinned.problems.push(`with auto=0 a song change moved the page to ${sceneAfter}`);
  await pinned.page.close();
  return { query: "song change: res=512, then res=512&auto=0", problems: [...following.problems, ...pinned.problems] };
}

mkdirSync("artifacts", { recursive: true });
const relay = startChild("src/relay/main.ts");
await wait(1500);
const source = startChild("src/dev/fake-source.ts");
await wait(1500);
if (relay.hasExited() || source.hasExited()) {
  relay.stop();
  source.stop();
  console.error(`The relay or the fake source did not stay up. Is port ${PORT} in use? Set CHECK_PORT to another.`);
  process.exit(1);
}
const browser = await puppeteer.launch({ headless: true, args: [...GL_FLAGS, "--window-size=1280,800"] });
const results = [];
try {
  for (const [index, query] of QUERIES.entries()) results.push(await checkView(browser, query, index));
  results.push(await checkSongChange(browser));
} finally {
  await browser.close();
  source.stop();
  relay.stop();
}
console.log(JSON.stringify(results, null, 1));
const failed = results.filter((result) => result.problems.length > 0);
process.exit(failed.length > 0 ? 1 : 0);
