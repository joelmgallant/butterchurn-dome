import { describe, expect, it } from "vitest";
import { BEAT_MIN_GAP_SECONDS } from "../src/web/beat";
import { TIME_WRAP_SECONDS } from "../src/web/scenes/formations/shared";
import {
  RESTING_SWARM_FRAME,
  SPENT_RIPPLES,
  advanceDriftClock,
  advanceRipples,
  advanceSwarmFrame,
  smoothAudio,
  type SwarmFrame,
} from "../src/web/scenes/swarmFrame";
import { AVERAGE_AUDIO, MAX_DRIFT_SPEED, MIN_DRIFT_SPEED, RIPPLE_SECONDS } from "../src/web/scenes/swarmMotion";

const FRAME = 1 / 90;
const levels = (bass: number, mid = 1, treble = 1) => ({ bass, mid, treble });

function run(start: SwarmFrame, frames: number, bass: number, mid = 1, treble = 1): SwarmFrame {
  let state = start;
  for (let frame = 0; frame < frames; frame++) state = advanceSwarmFrame(state, levels(bass, mid, treble), FRAME);
  return state;
}

describe("smoothAudio", () => {
  it("moves every band towards its raw level without reaching it in one frame", () => {
    const next = smoothAudio(AVERAGE_AUDIO, levels(3, 3, 3), FRAME);
    for (const band of [next.bass, next.mid, next.treble]) {
      expect(band).toBeGreaterThan(1);
      expect(band).toBeLessThan(3);
    }
  });

  it("follows bass and treble quickly, and mids slowly, since mids only set a pace", () => {
    const next = smoothAudio(AVERAGE_AUDIO, levels(3, 3, 3), FRAME);
    expect(next.bass).toBeGreaterThan(next.mid);
    expect(next.treble).toBeGreaterThan(next.mid);
  });

  it("settles on a steady level in every band", () => {
    let audio = AVERAGE_AUDIO;
    for (let frame = 0; frame < 900; frame++) audio = smoothAudio(audio, levels(1.4, 0.6, 2), FRAME);
    expect(audio.bass).toBeCloseTo(1.4, 3);
    expect(audio.mid).toBeCloseTo(0.6, 3);
    expect(audio.treble).toBeCloseTo(2, 3);
  });

  it("is left as it was by a frame with no usable time or levels that are not numbers", () => {
    expect(smoothAudio(AVERAGE_AUDIO, levels(3, 3, 3), 0)).toEqual(AVERAGE_AUDIO);
    expect(smoothAudio(AVERAGE_AUDIO, levels(Number.NaN, Number.NaN, Number.NaN), FRAME)).toEqual(AVERAGE_AUDIO);
  });
});

describe("advanceRipples", () => {
  it("starts with no wave travelling", () => {
    expect(SPENT_RIPPLES).toEqual([RIPPLE_SECONDS, RIPPLE_SECONDS]);
  });

  it("starts a new wave on a beat and keeps the one before it travelling", () => {
    const first = advanceRipples(SPENT_RIPPLES, true, FRAME);
    expect(first).toEqual([0, RIPPLE_SECONDS]);
    const later = advanceRipples(first, false, 0.3);
    expect(later[0]).toBeCloseTo(0.3);
    expect(advanceRipples(later, true, FRAME)).toEqual([0, later[0] + FRAME]);
  });

  it("ages the waves and lets them end, without counting up for ever", () => {
    const ended = advanceRipples([0.2, 0.9], false, 5);
    expect(ended).toEqual([RIPPLE_SECONDS, RIPPLE_SECONDS]);
  });

  it("is left alone by a frame with no usable time", () => {
    expect(advanceRipples([0.2, 0.9], false, Number.NaN)).toEqual([0.2, 0.9]);
  });
});

describe("advanceDriftClock", () => {
  it("runs at page time at average mids, faster with more and slower with less", () => {
    expect(advanceDriftClock(10, 1, 0.5)).toBeCloseTo(10.5);
    expect(advanceDriftClock(10, 2, 0.5)).toBeCloseTo(11);
    expect(advanceDriftClock(10, 100, 1)).toBeCloseTo(10 + MAX_DRIFT_SPEED);
  });

  it("keeps running in silence, so the swarm is calm and not frozen", () => {
    expect(advanceDriftClock(10, 0, 1)).toBeCloseTo(10 + MIN_DRIFT_SPEED);
  });

  it("never runs backwards, so a change in the mids never makes the swarm jump", () => {
    let clock = 5;
    for (const mid of [0, 3, 0.2, 9, 1]) {
      const next = advanceDriftClock(clock, mid, FRAME);
      expect(next).toBeGreaterThan(clock);
      expect(next - clock).toBeLessThanOrEqual(MAX_DRIFT_SPEED * FRAME + 1e-12);
      clock = next;
    }
  });

  it("starts again at the wrap, as the shader's clock does, and ignores a frame with no usable time", () => {
    expect(advanceDriftClock(TIME_WRAP_SECONDS - 0.25, 1, 0.5)).toBeCloseTo(0.25);
    expect(advanceDriftClock(10, 1, -1)).toBe(10);
  });
});

describe("advanceSwarmFrame", () => {
  it("is at rest, with no wave travelling, until something is heard", () => {
    const state = run(RESTING_SWARM_FRAME, 180, 1);
    expect(state.audio).toEqual(AVERAGE_AUDIO);
    expect(state.rippleAges).toEqual(SPENT_RIPPLES);
    expect(state.beat).toBe(false);
    expect(state.driftClock).toBeCloseTo(2);
  });

  it("starts a ripple on a beat, and says so for that frame only", () => {
    const settled = run(RESTING_SWARM_FRAME, 180, 1);
    const onBeat = advanceSwarmFrame(settled, levels(3), FRAME);
    expect(onBeat.beat).toBe(true);
    expect(onBeat.rippleAges[0]).toBe(0);
    const after = advanceSwarmFrame(onBeat, levels(3), FRAME);
    expect(after.beat).toBe(false);
    expect(after.rippleAges[0]).toBeCloseTo(FRAME);
  });

  it("cannot start ripples more often than the beat detector's minimum gap", () => {
    let state = run(RESTING_SWARM_FRAME, 90, 1);
    const beatFrames: number[] = [];
    for (let frame = 0; frame < 900; frame++) {
      state = advanceSwarmFrame(state, levels(frame % 2 === 0 ? 5 : 0.2), FRAME);
      if (state.beat) beatFrames.push(frame);
    }
    expect(beatFrames.length).toBeGreaterThan(1);
    for (let beat = 1; beat < beatFrames.length; beat++) {
      expect((beatFrames[beat] - beatFrames[beat - 1]) * FRAME).toBeGreaterThanOrEqual(BEAT_MIN_GAP_SECONDS - 1e-9);
    }
  });

  it("hears beats in the raw bass, not the smoothed, so a ripple leaves on the beat", () => {
    const settled = run(RESTING_SWARM_FRAME, 180, 1);
    const onBeat = advanceSwarmFrame(settled, levels(2), FRAME);
    expect(onBeat.audio.bass).toBeLessThan(1.3);
    expect(onBeat.beat).toBe(true);
  });

  it("holds the rain back for a moment after a beat, then lets it catch up", () => {
    const settled = run(RESTING_SWARM_FRAME, 180, 1);
    expect(settled.rainHeld).toBe(0);
    let state = advanceSwarmFrame(settled, levels(3), FRAME);
    for (let frame = 0; frame < 5; frame++) state = advanceSwarmFrame(state, levels(1), FRAME);
    expect(state.rainHeld).toBeGreaterThan(4 * FRAME);
    expect(run(state, 180, 1).rainHeld).toBe(0);
  });
});
