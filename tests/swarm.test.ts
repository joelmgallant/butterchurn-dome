import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { FORMATIONS, formationIndex } from "../src/web/scenes/formations/index";
import { SWARM_POINT_COUNT, createSwarmScene } from "../src/web/scenes/swarm";
import { swarmFragmentShader, swarmVertexShader } from "../src/web/scenes/swarmShader";
import { SHIFT_SECONDS } from "../src/web/scenes/swarmShift";
import { STREAK_SECONDS, earlierShiftProgress } from "../src/web/scenes/swarmStreaks";
import { AVERAGE_AUDIO, RIPPLE_SECONDS } from "../src/web/scenes/swarmMotion";
import type { FrameInfo, SceneSettings } from "../src/web/scenes/types";

const SETTINGS: SceneSettings = { tilesAcross: 4, tilesDown: 2, tunnelSpeed: "slow", streaks: true, land: false, hide: false };

function frame(delta: number, overrides: Partial<FrameInfo> = {}): FrameInfo {
  return {
    seconds: 10,
    delta,
    levels: { bass: 1, mid: 1, treble: 1 },
    head: new THREE.Vector3(0, 1.6, 0),
    forward: new THREE.Vector3(0, 0, -1),
    room: 0,
    surfaces: [],
    depth: null,
    ...overrides,
  };
}

function setUp(settings: SceneSettings = SETTINGS) {
  const inputs = { texture: new THREE.Texture(), waveform: new THREE.DataTexture(new Uint8Array(4), 2, 2) };
  const swarm = createSwarmScene(inputs, settings);
  const material = (swarm.object as THREE.Points).material as THREE.ShaderMaterial;
  const root = new THREE.Object3D();
  return { swarm, material, uniforms: material.uniforms, root };
}

describe("createSwarmScene", () => {
  it("is one set of points, the same count whatever the formation", () => {
    const { swarm } = setUp();
    const geometry = (swarm.object as THREE.Points).geometry;
    expect(SWARM_POINT_COUNT).toBe(30_000);
    expect(geometry.getAttribute("position").count).toBe(SWARM_POINT_COUNT);
    expect(geometry.getAttribute("frameCoordinate").count).toBe(SWARM_POINT_COUNT);
  });

  it("takes a formation at once while it is not being drawn", () => {
    const { swarm, uniforms, root } = setUp();
    swarm.shiftTo("vortex");
    expect(swarm.name).toBe("vortex");
    root.add(swarm.object);
    swarm.update(frame(0.01));
    expect(uniforms.toFormation.value).toBe(formationIndex("vortex"));
    expect(uniforms.shiftProgress.value).toBe(1);
    expect(uniforms.pointDiameter.value).toBeCloseTo(FORMATIONS.vortex.pointDiameter(AVERAGE_AUDIO));
  });

  it("flows to a formation asked for while it is being drawn, and is named for where it is going", () => {
    const { swarm, uniforms, root } = setUp();
    swarm.shiftTo("orb");
    root.add(swarm.object);
    swarm.update(frame(0.01));
    expect(swarm.isShifting()).toBe(false);
    swarm.shiftTo("fountain");
    expect(swarm.name).toBe("fountain");
    expect(swarm.isShifting()).toBe(true);
    swarm.update(frame(SHIFT_SECONDS / 2));
    expect(uniforms.fromFormation.value).toBe(formationIndex("orb"));
    expect(uniforms.toFormation.value).toBe(formationIndex("fountain"));
    expect(uniforms.shiftProgress.value).toBeCloseTo(0.5);
    const between = uniforms.pointDiameter.value;
    expect(between).toBeGreaterThan(FORMATIONS.orb.pointDiameter(AVERAGE_AUDIO));
    expect(between).toBeLessThan(FORMATIONS.fountain.pointDiameter(AVERAGE_AUDIO));
    swarm.update(frame(SHIFT_SECONDS));
    expect(uniforms.shiftProgress.value).toBe(1);
    expect(swarm.isShifting()).toBe(false);
  });

  it("fixes swarm space when it comes in, and leaves it alone on a shift", () => {
    const { swarm, uniforms, root } = setUp();
    root.add(swarm.object);
    swarm.update(frame(0.01, { head: new THREE.Vector3(1, 1.3, 2) }));
    expect(swarm.object.position.toArray()).toEqual([1, 0, 2]);
    expect(uniforms.headHeight.value).toBe(1.3);
    swarm.shiftTo("vortex");
    swarm.update(frame(0.01, { head: new THREE.Vector3(5, 1.8, 5) }));
    expect(swarm.object.position.toArray()).toEqual([1, 0, 2]);
    expect(uniforms.headHeight.value).toBe(1.3);
  });

  it("is placed again when it is attached afresh, as on entering the headset", () => {
    const { swarm, uniforms, root } = setUp();
    root.add(swarm.object);
    swarm.update(frame(0.01));
    root.remove(swarm.object);
    root.add(swarm.object);
    swarm.update(frame(0.01, { head: new THREE.Vector3(3, 1.1, 0) }));
    expect(swarm.object.position.x).toBe(3);
    expect(uniforms.headHeight.value).toBe(1.1);
  });

  it("hands the shader a clock that starts again, and the waveform's newest row", () => {
    const { swarm, uniforms, root } = setUp();
    root.add(swarm.object);
    swarm.update(frame(0.01, { seconds: 3600 + 7 }));
    expect(uniforms.clock.value).toBeCloseTo(7);
    expect(uniforms.newestRow.value).toBe(0);
  });

  it("starts a ripple from the formation's centre when the bass jumps, and keeps the drift moving", () => {
    const { swarm, uniforms, root } = setUp();
    swarm.shiftTo("orb");
    root.add(swarm.object);
    for (let frames = 0; frames < 90; frames++) swarm.update(frame(1 / 90));
    expect(uniforms.rippleAges.value.x).toBe(RIPPLE_SECONDS);
    expect(uniforms.driftClock.value).toBeCloseTo(1);
    swarm.update(frame(1 / 90, { levels: { bass: 3, mid: 1, treble: 1 } }));
    expect(uniforms.rippleAges.value.x).toBe(0);
    expect(uniforms.rippleCentre.value.toArray()).toEqual(FORMATIONS.orb.centre(1.6));
  });

  it("moves the ripples' centre with the swarm during a shift", () => {
    const { swarm, uniforms, root } = setUp();
    swarm.shiftTo("orb");
    root.add(swarm.object);
    swarm.update(frame(0.01));
    swarm.shiftTo("fountain");
    swarm.update(frame(SHIFT_SECONDS / 2));
    const [, orbHeight, orbAhead] = FORMATIONS.orb.centre(1.6);
    const [, fountainHeight, fountainAhead] = FORMATIONS.fountain.centre(1.6);
    expect(uniforms.rippleCentre.value.y).toBeCloseTo((orbHeight + fountainHeight) / 2);
    expect(uniforms.rippleCentre.value.z).toBeCloseTo((orbAhead + fountainAhead) / 2);
  });

  it("gives every point a size and a twinkle seed, and twinkles only when the treble is above its average", () => {
    const { swarm, uniforms, root } = setUp();
    expect((swarm.object as THREE.Points).geometry.getAttribute("lookSeeds").count).toBe(SWARM_POINT_COUNT);
    root.add(swarm.object);
    for (let frames = 0; frames < 30; frames++) swarm.update(frame(1 / 90));
    expect(uniforms.twinkleStrength.value).toBe(0);
    for (let frames = 0; frames < 30; frames++) swarm.update(frame(1 / 90, { levels: { bass: 1, mid: 1, treble: 2.5 } }));
    expect(uniforms.twinkleStrength.value).toBeGreaterThan(0.5);
  });

  it("is built with the streak shaders when streaks are on and the plain ones when they are off", () => {
    const streaked = setUp().material;
    expect(streaked.vertexShader).toBe(swarmVertexShader(true));
    expect(streaked.fragmentShader).toBe(swarmFragmentShader(true));
    const plain = setUp({ ...SETTINGS, streaks: false }).material;
    expect(plain.vertexShader).toBe(swarmVertexShader(false));
    expect(plain.fragmentShader).toBe(swarmFragmentShader(false));
  });

  it("tells the shader how far a shift had got a moment earlier", () => {
    const { swarm, uniforms, root } = setUp();
    root.add(swarm.object);
    swarm.update(frame(0.01));
    expect(uniforms.earlierShiftProgress.value).toBe(1);
    swarm.shiftTo("fountain");
    swarm.update(frame(SHIFT_SECONDS / 2));
    expect(uniforms.earlierShiftProgress.value).toBeCloseTo(earlierShiftProgress(0.5, true));
    expect(uniforms.earlierShiftProgress.value).toBeLessThan(uniforms.shiftProgress.value);
    swarm.update(frame(SHIFT_SECONDS));
    expect(uniforms.earlierShiftProgress.value).toBe(1);
  });

  it("tells the shader the hold the rain had a moment earlier: less while it hangs on a beat", () => {
    const { swarm, uniforms, root } = setUp();
    root.add(swarm.object);
    const quiet = { bass: 1, mid: 1, treble: 1 };
    for (let settle = 0; settle < 60; settle++) swarm.update(frame(1 / 60, { levels: quiet }));
    expect(uniforms.rainHeld.value).toBe(0);
    expect(uniforms.earlierRainHeld.value).toBe(0);
    // A beat: the rain hangs, its clock held back a frame's worth more each frame.
    swarm.update(frame(1 / 60, { levels: { bass: 3, mid: 1, treble: 1 } }));
    swarm.update(frame(1 / 60, { levels: quiet }));
    swarm.update(frame(1 / 60, { levels: quiet }));
    swarm.update(frame(1 / 60, { levels: quiet }));
    expect(uniforms.rainHeld.value).toBeGreaterThan(STREAK_SECONDS);
    expect(uniforms.earlierRainHeld.value).toBeCloseTo(uniforms.rainHeld.value - STREAK_SECONDS);
  });
});
