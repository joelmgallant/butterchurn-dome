// What the page check is built from: see check-page.mjs.
import { spawn } from "node:child_process";

// Kept in step with SCENE_NAMES and FORMATION_NAMES in src/web/scenes/types.ts, and with
// SHIFT_SECONDS in src/web/scenes/swarmShift.ts, which a plain script cannot import.
export const FORMATIONS = ["particles", "orb", "fountain", "vortex", "galaxy", "ribbons", "rain", "ring"];
export const SCENE_ORDER = ["dome", "tunnel", "shards", "terrain", ...FORMATIONS];
export const SHIFT_MS = 2000;

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A step between two of the swarm's formations flows; every other step fades through black. */
export function isFlow(from, to) {
  return FORMATIONS.includes(from) && FORMATIONS.includes(to);
}

/** Polls until the check passes; false when it still has not after the timeout. */
export async function eventually(check, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return true;
    await wait(200);
  }
  return false;
}

// Run through node itself, not npx: killing an npx wrapper leaves the script it started running,
// and a relay left behind keeps the port, so the next check would talk to old code.
export function startChild(script, env) {
  const child = spawn(process.execPath, ["--import", "tsx", script], { env: { ...process.env, ...env }, stdio: "ignore" });
  return { stop: () => child.kill(), hasExited: () => child.exitCode !== null };
}

/**
 * Reads the picture right after a frame is drawn; true when under 1% of it is lit. It reads
 * the whole frame and looks at every fourth pixel each way: scenes such as the particle cloud
 * and the shards are black between their parts, so a handful of sample points could all miss a
 * picture that is there, and a stray lit pixel or a sliver should not count as a picture.
 */
export const IS_BLACK = `new Promise((resolve) => requestAnimationFrame(() => {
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

/**
 * Starts noting whether the curtain is drawn at any moment from here on, in
 * `window.curtainWasDrawn`. The page writes `data-curtain` on its status line each time the
 * curtain comes or goes, so no frame of it is missed however slowly the check polls.
 */
export const WATCH_CURTAIN = `(() => {
  const status = document.querySelector("#status");
  window.curtainWasDrawn = status.dataset.curtain === "drawn";
  new MutationObserver(() => {
    if (status.dataset.curtain === "drawn") window.curtainWasDrawn = true;
  }).observe(status, { attributes: true, attributeFilter: ["data-curtain"] });
})()`;

/** Opens the page and collects anything it logs as an error. */
export async function openPage(browser, address, settleMs) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  const problems = [];
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(`console: ${message.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
  await page.goto(address, { waitUntil: "load" });
  await wait(settleMs);
  const shownScene = () => page.$eval("#status", (element) => element.dataset.scene);
  const shownRoom = () => page.$eval("#status", (element) => element.dataset.room);
  return { page, problems, shownScene, shownRoom };
}
