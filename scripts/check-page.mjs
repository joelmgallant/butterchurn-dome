// Desktop end-to-end check. Starts a relay and the fake source on a spare port, opens the
// page in headless Chrome once per query string, and fails if the page logs an error, the
// picture is black, or a next-preset request does not come back as a new preset.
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
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function startChild(script) {
  const child = spawn("npx", ["tsx", script], { env: { ...process.env, PORT }, stdio: "ignore" });
  return () => child.kill();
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
  const before = await status();
  if (await page.evaluate(IS_BLACK)) problems.push("the picture is black");
  await page.screenshot({ path: `artifacts/check-${index}.png` });
  await page.keyboard.press("n");
  await wait(SETTLE_MS / 2);
  const after = await status();
  if (before === after) problems.push("pressing N did not change the preset");
  if (!after.startsWith("Live from Cider")) problems.push(`unexpected status: ${after}`);
  await page.close();
  return { query, screenshot: `artifacts/check-${index}.png`, status: after, problems };
}

mkdirSync("artifacts", { recursive: true });
const stopRelay = startChild("src/relay/main.ts");
await wait(1500);
const stopSource = startChild("src/dev/fake-source.ts");
await wait(1500);
const browser = await puppeteer.launch({ headless: true, args: [...GL_FLAGS, "--window-size=1280,800"] });
const results = [];
try {
  for (const [index, query] of QUERIES.entries()) results.push(await checkView(browser, query, index));
} finally {
  await browser.close();
  stopSource();
  stopRelay();
}
console.log(JSON.stringify(results, null, 1));
const failed = results.filter((result) => result.problems.length > 0);
process.exit(failed.length > 0 ? 1 : 0);
