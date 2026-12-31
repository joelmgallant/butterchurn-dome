import { glslFloat } from "./formations/shared";
import { SHIFT_SECONDS } from "./swarmShift";

/**
 * Streaks: a point moving fast across the view is drawn stretched along its direction of
 * travel. The shader finds the travel by working the point's place out a second time, a moment
 * earlier, which makes this the most expensive thing the swarm does. Plain functions here are
 * the reference the two chunks are written from: change them together.
 */

/**
 * The switch for the whole feature. False, the swarm's shader is built without the second
 * evaluation, whatever the address says, and the picture is as it was before streaks.
 */
export const STREAKS_ENABLED = true;
/** How far back the earlier place is. Longer than a frame, so a streak is long enough to see. */
export const STREAK_SECONDS = 0.04;
/** A point that crosses less than this many of its own widths in that time stays a round dot. */
export const STREAK_SLOW_DIAMETERS = 0.75;
/** The longest a streak can be, in the point's own widths, on top of the dot itself. */
export const MAX_STREAK_DIAMETERS = 4;

interface OnScreen {
  x: number;
  y: number;
}

/** Whether streaks are drawn, given what the page was asked for. */
export function streaksDrawn(asked: boolean): boolean {
  return STREAKS_ENABLED && asked;
}

/**
 * How far a shift had got a moment earlier, for working out where a point was then: the flow
 * between formations is the fastest the points ever move. With no shift running it is settled,
 * as the progress itself is, so the earlier place costs one formation and not two.
 */
export function earlierShiftProgress(progress: number, shifting: boolean): number {
  return shifting ? Math.max(0, progress - STREAK_SECONDS / SHIFT_SECONDS) : 1;
}

/**
 * How far a formation's clock was held back a moment earlier, from the hold now and on the
 * last frame. The rain hangs on a beat by holding its clock, and then catches up: worked out
 * with today's hold, a hanging raindrop's earlier place would be up the line it is not falling
 * down, and it would be drawn as a streak while standing still.
 */
export function earlierHeldSeconds(heldNow: number, heldLastFrame: number, deltaSeconds: number): number {
  if (!(deltaSeconds > 0)) return heldNow;
  const heldPerSecond = (heldNow - heldLastFrame) / deltaSeconds;
  return Math.max(0, heldNow - heldPerSecond * STREAK_SECONDS);
}

/**
 * Whether a point was not showing a moment earlier and is now. Such a point has not travelled
 * from where it was: a fountain point fades out where it lands and starts again at the base,
 * and a streak between the two would point across the fountain at a point that is rising.
 */
export function appearedSince(brightnessNow: number, brightnessEarlier: number): boolean {
  return brightnessEarlier < 0.5 * brightnessNow;
}

/** Closer than this to the viewer's own plane, or behind it, a point has no place on the screen. */
const NEAREST_CLIP_W = 1e-3;

/**
 * How far a point moved across the view, in pixels with y up, from its place a moment earlier
 * to its place now, both as the projection gives them (clip space). `viewport` is the size of
 * what is being drawn into.
 */
export function screenTravel(
  nowClip: OnScreen & { w: number },
  earlierClip: OnScreen & { w: number },
  viewport: OnScreen,
): OnScreen {
  if (nowClip.w < NEAREST_CLIP_W || earlierClip.w < NEAREST_CLIP_W) return { x: 0, y: 0 };
  return {
    x: (nowClip.x / nowClip.w - earlierClip.x / earlierClip.w) * 0.5 * viewport.x,
    y: (nowClip.y / nowClip.w - earlierClip.y / earlierClip.w) * 0.5 * viewport.y,
  };
}

/** Shorter than this, in pixels, travel has no direction worth the name. */
const NO_TRAVEL_PIXELS = 1e-4;

/**
 * How a point is stretched, given how far it moved across the view (in pixels, y up) since a
 * moment earlier and how wide it is drawn. `stretch` is the streak's length over the dot's
 * width: 1 is a round dot. Slow points are left round; past that the streak grows with speed
 * from nothing, up to its cap.
 */
export function streak(travelPixels: OnScreen, diameterPixels: number): { stretch: number; direction: OnScreen } {
  const travelled = Math.hypot(travelPixels.x, travelPixels.y);
  if (!(travelled > NO_TRAVEL_PIXELS)) return { stretch: 1, direction: { x: 1, y: 0 } };
  const beyondSlow = travelled / diameterPixels - STREAK_SLOW_DIAMETERS;
  return {
    stretch: 1 + Math.min(MAX_STREAK_DIAMETERS, Math.max(0, beyondSlow)),
    direction: { x: travelPixels.x / travelled, y: travelPixels.y / travelled },
  };
}

/**
 * How far a spot in the point's square is from the streak's middle line, where 1 is the edge
 * of the shape: what the soft edge is drawn from. The shape is the round dot drawn out along
 * `direction` into a rod with round ends; with no stretch it is the dot's own distance from
 * its middle. `pointCoordinate` is as the shader gets it: 0..1 each way, y down the screen.
 */
export function streakShape(pointCoordinate: OnScreen, direction: OnScreen, stretch: number): number {
  // In dot radii. The square is `stretch` dots wide, and its y is flipped to run up the screen.
  const fromMiddle = { x: (pointCoordinate.x - 0.5) * 2 * stretch, y: -(pointCoordinate.y - 0.5) * 2 * stretch };
  const along = fromMiddle.x * direction.x + fromMiddle.y * direction.y;
  const across = -fromMiddle.x * direction.y + fromMiddle.y * direction.x;
  const beyondEnd = Math.max(0, Math.abs(along) - (stretch - 1));
  return Math.hypot(beyondEnd, across);
}

/**
 * How much a streak is dimmed: by how many times more of the picture it covers than the dot
 * (a rod with round ends against a disc), so stretching a point adds no light to the swarm.
 */
export function streakDimming(stretch: number): number {
  return 1 / (1 + (4 / Math.PI) * (stretch - 1));
}

// The vertex shader's part: screenTravel(), appearedSince(), streak() and streakDimming(). A
// streak is passed about as one vector: xy is the direction, z the stretch.
export const STREAK_VERTEX_GLSL = /* glsl */ `
  const float STREAK_SECONDS = ${glslFloat(STREAK_SECONDS)};

  // The scene is handed only the height of what it draws into; the projection gives the shape.
  vec2 travelPixels(vec4 nowClip, vec4 earlierClip, float viewportHeight) {
    if (nowClip.w < ${glslFloat(NEAREST_CLIP_W)} || earlierClip.w < ${glslFloat(NEAREST_CLIP_W)}) return vec2(0.0);
    vec2 viewport = vec2(viewportHeight * projectionMatrix[1][1] / projectionMatrix[0][0], viewportHeight);
    return (nowClip.xy / nowClip.w - earlierClip.xy / earlierClip.w) * 0.5 * viewport;
  }

  bool appearedSince(float brightnessNow, float brightnessEarlier) {
    return brightnessEarlier < 0.5 * brightnessNow;
  }

  vec3 pointStreak(vec2 travelPixels, float diameterPixels) {
    float travelled = length(travelPixels);
    if (!(travelled > ${glslFloat(NO_TRAVEL_PIXELS)})) return vec3(1.0, 0.0, 1.0);
    float beyondSlow = travelled / diameterPixels - ${glslFloat(STREAK_SLOW_DIAMETERS)};
    return vec3(travelPixels / travelled, 1.0 + clamp(beyondSlow, 0.0, ${glslFloat(MAX_STREAK_DIAMETERS)}));
  }

  float streakDimming(float stretch) {
    return 1.0 / (1.0 + ${glslFloat(4 / Math.PI)} * (stretch - 1.0));
  }
`;

// The fragment shader's part: streakShape(), given the soft edge softDisc() gives a round dot.
export const STREAK_FRAGMENT_GLSL = /* glsl */ `
  float streakedDisc(vec2 pointCoordinate, vec3 streak) {
    vec2 fromMiddle = (pointCoordinate - 0.5) * 2.0 * streak.z;
    fromMiddle.y = -fromMiddle.y;
    float along = dot(fromMiddle, streak.xy);
    float across = dot(fromMiddle, vec2(-streak.y, streak.x));
    float beyondEnd = max(0.0, abs(along) - (streak.z - 1.0));
    return 1.0 - smoothstep(0.4, 1.0, length(vec2(beyondEnd, across)));
  }
`;
