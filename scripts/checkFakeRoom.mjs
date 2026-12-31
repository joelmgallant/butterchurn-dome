// The fake-room part of the page check: see check-page.mjs. `fakeroom=1` stands a made-up room
// in for the headset's on the flat page, which is the only way the swarm's landing can be
// drawn without a headset. Each view here runs the swarm's shader with landing in it and the
// room's surfaces handed over; it must log no error and draw a picture. Whether the landing
// looks right is for whoever reads the screenshots: a picture that is lit but wrong passes.
import { IS_BLACK, eventually, openPage, wait } from "./checkPageTools.mjs";

const SETTLE_MS = 4000;
const LIT_TIMEOUT_MS = 10_000;
// Rain and the fountain cross the fake floor and table all the time; the galaxy is wide enough
// to meet the fake wall ahead.
const FAKE_ROOM_FORMATIONS = ["rain", "fountain", "galaxy"];
// The table is a metre ahead and below eye level, out of a level view: the check drags the
// view down to it. Kept in step with RADIANS_PER_PIXEL in src/web/look.ts: about 35 degrees.
const LOOK_DOWN_PIXELS = 150;

/** The fake-room views: the room showing (without it nothing lands), the scene and formation held still. */
export const FAKE_ROOM_VIEWS = FAKE_ROOM_FORMATIONS.map(
  (formation) => `res=1024&scene=${formation}&fakeroom=1&room=1&auto=0&shift=0`,
);

/** Drags the flat page's view down, as a viewer looking at the table would. Dragging up looks down. */
async function lookDown(page) {
  await page.mouse.move(640, 500);
  await page.mouse.down();
  await page.mouse.move(640, 500 - LOOK_DOWN_PIXELS, { steps: 10 });
  await page.mouse.up();
}

async function checkFakeRoomView(browser, base, query) {
  const { page, problems } = await openPage(browser, `${base}?${query}`, SETTLE_MS);
  const formation = new URLSearchParams(query).get("scene");
  const screenshot = `artifacts/fake-room-${formation}.png`;
  // As in the main check: a dark preset lights too few of a point scene's pixels to count, so
  // one more is asked for before the picture is called black.
  const isLit = () => eventually(async () => !(await page.evaluate(IS_BLACK)), LIT_TIMEOUT_MS);
  let lit = await isLit();
  if (!lit) {
    await page.keyboard.press("n");
    lit = await isLit();
  }
  if (!lit) problems.push("the picture is black");
  await page.screenshot({ path: screenshot });
  await lookDown(page);
  await wait(500);
  const lookingDown = `artifacts/fake-room-${formation}-looking-down.png`;
  await page.screenshot({ path: lookingDown });
  await page.close();
  return { query, screenshot, lookingDown, problems };
}

export async function checkFakeRoom(browser, base) {
  const results = [];
  for (const query of FAKE_ROOM_VIEWS) results.push(await checkFakeRoomView(browser, base, query));
  return results;
}
