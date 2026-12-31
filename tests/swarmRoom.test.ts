import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createFakeDepth, fakeRoomSurfaces } from "../src/web/room/fakeRoom";
import { MAX_SURFACES, type Surface } from "../src/web/room/surfaces";
import { createSwarmScene } from "../src/web/scenes/swarm";
import { swarmFragmentShader, swarmVertexShader } from "../src/web/scenes/swarmShader";
import type { FrameInfo, SceneSettings } from "../src/web/scenes/types";

const SETTINGS: SceneSettings = { tilesAcross: 4, tilesDown: 2, tunnelSpeed: "slow", streaks: true, land: true, hide: false };

function frame(overrides: Partial<FrameInfo> = {}): FrameInfo {
  return {
    seconds: 10,
    delta: 0.01,
    levels: { bass: 1, mid: 1, treble: 1 },
    head: new THREE.Vector3(0, 1.6, 0),
    forward: new THREE.Vector3(0, 0, -1),
    room: 1,
    surfaces: [],
    depth: null,
    ...overrides,
  };
}

function setUp(settings: Partial<SceneSettings> = {}) {
  const inputs = { texture: new THREE.Texture(), waveform: new THREE.DataTexture(new Uint8Array(4), 2, 2) };
  const swarm = createSwarmScene(inputs, { ...SETTINGS, ...settings });
  const material = (swarm.object as THREE.Points).material as THREE.ShaderMaterial;
  new THREE.Object3D().add(swarm.object);
  return { swarm, material, uniforms: material.uniforms };
}

describe("the swarm and the room's surfaces", () => {
  const room = fakeRoomSurfaces();

  it("is built with the landing shader when landing is on, and with phase 4's when it is off", () => {
    expect(setUp().material.vertexShader).toBe(swarmVertexShader(true, { land: true, hide: false }));
    expect(setUp({ land: false }).material.vertexShader).toBe(swarmVertexShader(true));
    expect(setUp({ land: false, streaks: false }).material.vertexShader).toBe(swarmVertexShader(false));
  });

  it("has room in its uniforms for the most surfaces the shader checks", () => {
    const { uniforms } = setUp();
    for (const name of ["surfaceCentres", "surfaceNormals", "surfaceAcrosses", "surfaceUps", "surfaceHalves"]) {
      expect(uniforms[name].value).toHaveLength(MAX_SURFACES);
    }
    expect(uniforms.surfaceCount.value).toBe(0);
    expect(uniforms.landAmount.value).toBe(0);
  });

  it("hands the frame's surfaces to the shader", () => {
    const { swarm, uniforms } = setUp();
    swarm.update(frame({ surfaces: room }));
    expect(uniforms.surfaceCount.value).toBe(room.length);
    const table = room[6];
    expect(uniforms.surfaceCentres.value[6].toArray()).toEqual([...table.centre]);
    expect(uniforms.surfaceNormals.value[6].toArray()).toEqual([...table.normal]);
    expect(uniforms.surfaceAcrosses.value[6].toArray()).toEqual([...table.across]);
    expect(uniforms.surfaceUps.value[6].toArray()).toEqual([...table.up]);
    expect(uniforms.surfaceHalves.value[6].toArray()).toEqual([table.halfAcross, table.halfUp]);
  });

  it("follows the surfaces as they change, and uses no more than the shader has room for", () => {
    const { swarm, uniforms } = setUp();
    swarm.update(frame({ surfaces: room }));
    swarm.update(frame({ surfaces: room.slice(0, 2) }));
    expect(uniforms.surfaceCount.value).toBe(2);
    const many: Surface[] = Array.from({ length: MAX_SURFACES + 4 }, () => room[0]);
    swarm.update(frame({ surfaces: many }));
    expect(uniforms.surfaceCount.value).toBe(MAX_SURFACES);
  });

  it("lands by as much as the room shows", () => {
    const { swarm, uniforms } = setUp();
    swarm.update(frame({ surfaces: room, room: 1 }));
    expect(uniforms.landAmount.value).toBe(1);
    swarm.update(frame({ surfaces: room, room: 0.3 }));
    expect(uniforms.landAmount.value).toBe(0.3);
    swarm.update(frame({ surfaces: room, room: 0 }));
    expect(uniforms.landAmount.value).toBe(0);
  });

  it("does not land with no surfaces, or with landing off", () => {
    const { swarm, uniforms } = setUp();
    swarm.update(frame({ surfaces: [] }));
    expect(uniforms.landAmount.value).toBe(0);
    const off = setUp({ land: false });
    off.swarm.update(frame({ surfaces: room }));
    expect(off.uniforms.landAmount.value).toBe(0);
  });
});

describe("the swarm and the room's depth picture", () => {
  const depth = { ...createFakeDepth(), eyeWidth: 1280, eyeHeight: 800 };

  it("is built with the hiding shaders when hiding is on, and with phase 4's when it is off", () => {
    const hiding = setUp({ land: false, hide: true });
    expect(hiding.material.vertexShader).toBe(swarmVertexShader(true, { hide: true }));
    expect(hiding.material.fragmentShader).toBe(swarmFragmentShader(true, { hide: true }));
    expect(setUp({ land: false, hide: false }).material.fragmentShader).toBe(swarmFragmentShader(true));
  });

  it("hands the frame's depth picture to the shader, with one eye's size and the range it covers", () => {
    const { swarm, uniforms } = setUp({ hide: true });
    swarm.update(frame({ depth }));
    expect(uniforms.roomDepth.value).toBe(depth.texture);
    expect(uniforms.roomDepthEyeSize.value.toArray()).toEqual([1280, 800]);
    expect(uniforms.roomDepthRange.value.x).toBeCloseTo(0.1);
    expect(uniforms.roomDepthRange.value.y).toBeCloseTo(0.001);
  });

  it("gives the shader a range it can work with when the far distance is infinite", () => {
    const { swarm, uniforms } = setUp({ hide: true });
    swarm.update(frame({ depth: { ...depth, far: Infinity } }));
    expect(uniforms.roomDepthRange.value.toArray()).toEqual([0.1, 0]);
  });

  it("hides by as much as the room shows", () => {
    const { swarm, uniforms } = setUp({ hide: true });
    swarm.update(frame({ depth, room: 1 }));
    expect(uniforms.hideAmount.value).toBe(1);
    swarm.update(frame({ depth, room: 0.3 }));
    expect(uniforms.hideAmount.value).toBe(0.3);
    swarm.update(frame({ depth, room: 0 }));
    expect(uniforms.hideAmount.value).toBe(0);
  });

  it("does not hide with no depth picture, and lets go of the one it had", () => {
    const { swarm, uniforms } = setUp({ hide: true });
    swarm.update(frame({ depth }));
    swarm.update(frame({ depth: null }));
    expect(uniforms.hideAmount.value).toBe(0);
    expect(uniforms.roomDepth.value).toBeNull();
  });

  it("does not hide with hiding off, whatever the frame holds", () => {
    const { swarm, uniforms } = setUp({ hide: false });
    swarm.update(frame({ depth }));
    expect(uniforms.hideAmount.value).toBe(0);
    expect(uniforms.roomDepth.value).toBeNull();
  });
});
