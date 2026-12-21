// Desktop end-to-end check. Starts a relay and the fake source on a spare port, opens the
// page in headless Chrome once per query string, and fails if the page logs an error, the
// picture is black, a next-preset request does not come back as a new preset, the page is
// not in the scene the query asks for, or a next-scene request does not reach the next scene.
//
//   npm run build && npm run check-page                       # the default views
//   npm run check-page -- "scene=tunnel" "scene=terrain&copy=1"
//
// Screenshots land in artifacts/ (not committed). Without a GPU, set DOME_SOFTWARE_GL=1.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import puppeteer from "puppeteer";

const PORT = process.env.CHECK_PORT ?? "7399";
const BASE = `http://127.0.0.1:${PORT}/`;
const QUERIES = process.argv.slice(2).length > 0 ? process.argv.slice(2) : ["res=1024", "res=1024&copy=1"];
const GL_FLAGS = process.env.DOME_SOFTWARE_GL
  ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
  : ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"];
const SETTLE_MS = 4000;
// Half a second to black and half a second back, with room for slow software rendering.
const TRANSITION_MS = 1500;
// Kept in step with SCENE_NAMES in src/web/scenes/types.ts, which a plain script cannot import.
const SCENE_ORDER = ["dome", "tunnel", "particles", "shards", "terrain"];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Run through node itself, not npx: killing an npx wrapper leaves the script it started running,
// and a relay left behind keeps the port, so the next check would talk to old code.
function startChild(script) {
  const child = spawn(process.execPath, ["--import", "tsx", script], { env: { ...process.env, PORT }, stdio: "ignore" });
  return { stop: () => child.kill(), hasExited: () => child.exitCode !== null };
}

/** Samples the picture right after a frame is drawn; true when every sample is black. */
const IS_BLACK = `new Promise((resolve) => requestAnimationFrame(() => {
  const gl = document.querySelector("#view").getContext("webgl2");
  const pixel = new Uint8Array(4);
  let lit = 0;
  for (let step = 1; step < 8; step++) {
    for (const y of [0.25, 0.5, 0.75]) {
      gl.readPixels(Math.floor(gl.drawingBufferWidth * step / 8), Math.floor(gl.drawingBufferHeight * y), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      if (pixel[0] + pixel[1] + pixel[2] > 24) lit += 1;
    }
  }
  resolve(lit === 0);
}))`;

/** The scene a query starts in: an unknown or missing name means the dome. */
function startingScene(query) {
  const asked = new URLSearchParams(query).get("scene");
  return SCENE_ORDER.includes(asked) ? asked : "dome";
}

async function checkView(browser, query, index) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  const problems = [];
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(`console: ${message.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
  await page.goto(`${BASE}?${query}`, { waitUntil: "load" });
  await wait(SETTLE_MS);
  const status = () => page.$eval("#status", (element) => element.textContent);
  const shownScene = () => page.$eval("#status", (element) => element.dataset.scene);
  const scene = startingScene(query);
  const screenshot = `artifacts/check-${index}-${scene}.png`;
  const before = await status();
  if (await page.evaluate(IS_BLACK)) problems.push("the picture is black");
  await page.screenshot({ path: screenshot });
  await page.keyboard.press("n");
  await wait(SETTLE_MS / 2);
  const after = await status();
  if (before === after) problems.push("pressing N did not change the preset");
  if (!after.startsWith("Live from Cider")) problems.push(`unexpected status: ${after}`);
  const sceneAtStart = await shownScene();
  if (sceneAtStart !== scene) problems.push(`expected scene ${scene}, the page reports ${sceneAtStart}`);
  const following = SCENE_ORDER[(SCENE_ORDER.indexOf(scene) + 1) % SCENE_ORDER.length];
  await page.keyboard.press("s");
  await wait(TRANSITION_MS);
  const sceneAfter = await shownScene();
  if (sceneAfter !== following) problems.push(`pressing S should reach ${following}, the page reports ${sceneAfter}`);
  if (await page.evaluate(IS_BLACK)) problems.push("the picture is black after the scene change");
  await page.close();
  return { query, scene, sceneAfter, screenshot, status: after, problems };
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
} finally {
  await browser.close();
  source.stop();
  relay.stop();
}
console.log(JSON.stringify(results, null, 1));
const failed = results.filter((result) => result.problems.length > 0);
process.exit(failed.length > 0 ? 1 : 0);
