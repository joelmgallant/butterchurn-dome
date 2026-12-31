// The big-moment part of the page check: see check-page.mjs. The fake source plays a quiet
// passage and comes back in. A page showing a formation must flow to another formation when
// it does, and a page opened with shift=0 must stay where it is.
import { FORMATIONS } from "./sceneNames.mjs";
import { WATCH_CURTAIN, eventually, openPage, startChild, wait } from "./checkPageTools.mjs";

// The page calls nothing a big moment in its first 20 seconds, and the source must be heard
// at its usual level for a while before the quiet means anything, so the drop comes late.
const DROP_AT_SECONDS = 34;
// Software rendering draws a few frames a second, and the music takes a beat or two to climb.
const HEARD_WITHIN_MS = 15_000;
const SETTLE_MS = 4000;
const STARTING_FORMATION = "vortex";

/** Plays one drop at a page and reports where the page was just before it and some while after. */
async function playDrop(browser, port, query) {
  const source = startChild("src/dev/fake-source.ts", {
    PORT: port,
    DROP_AT_SECONDS: String(DROP_AT_SECONDS),
    TRACK_SECONDS: "600",
  });
  const dropAt = Date.now() + DROP_AT_SECONDS * 1000;
  try {
    const { page, problems, shownScene } = await openPage(browser, `http://127.0.0.1:${port}/?${query}`, SETTLE_MS);
    await page.evaluate(WATCH_CURTAIN);
    await wait(Math.max(0, dropAt - Date.now()));
    const sceneBefore = await shownScene();
    await eventually(async () => (await shownScene()) !== sceneBefore, HEARD_WITHIN_MS);
    const sceneAfter = await shownScene();
    const curtainDrawn = await page.evaluate("window.curtainWasDrawn");
    await page.close();
    return { problems, sceneBefore, sceneAfter, curtainDrawn };
  } finally {
    source.stop();
  }
}

/** What is wrong with a page that should have shifted on the drop. */
function shiftProblems({ sceneBefore, sceneAfter, curtainDrawn }) {
  if (sceneBefore !== STARTING_FORMATION) return [`the swarm shifted to ${sceneBefore} before the music came back in`];
  if (sceneAfter === STARTING_FORMATION) return ["the swarm did not shift when the music came back in"];
  if (!FORMATIONS.includes(sceneAfter)) return [`the big moment took the page out of the swarm, to ${sceneAfter}`];
  return curtainDrawn ? [`the shift to ${sceneAfter} on the big moment drew the curtain`] : [];
}

/** Runs on its own relay, so its source is the only one the pages hear. */
export async function checkBigMoment(browser, port) {
  const view = `res=512&auto=0&scene=${STARTING_FORMATION}`;
  const relay = startChild("src/relay/main.ts", { PORT: port });
  await wait(1500);
  try {
    const shifting = await playDrop(browser, port, view);
    const pinned = await playDrop(browser, port, `${view}&shift=0`);
    const stayed = pinned.sceneAfter === STARTING_FORMATION;
    return {
      query: `big moment: ${view}, then with shift=0`,
      sceneAfter: shifting.sceneAfter,
      problems: [
        ...shifting.problems,
        ...shiftProblems(shifting),
        ...pinned.problems,
        ...(stayed ? [] : [`with shift=0 a big moment moved the page to ${pinned.sceneAfter}`]),
      ],
    };
  } finally {
    relay.stop();
  }
}
