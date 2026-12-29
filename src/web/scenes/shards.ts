import * as THREE from "three";
import { createAnchor } from "./anchor";
import { SHARD_COUNT, SHARD_SEED, generateShardLayout, type ShardPanel } from "./shardLayout";
import { LEVEL_SMOOTHING_SECONDS, tiltDrive } from "./shardMotion";
import { smoothLevel } from "./smoothing";
import type { SceneFactory } from "./types";

// Everything that moves is worked out here from values fixed per panel at creation, so nothing
// is uploaded per frame. The drift is an ellipse whose reach is |driftAlong|, and each tilt is
// tiltAmounts times a drive the page caps at -1..1: both bounded by MAX_DRIFT_METRES and
// MAX_TILT_RADIANS in shardLayout.ts, which is what its near-zone test relies on. The tilt
// turns the panel about its own centre, before the resting orientation is applied.
const VERTEX_SHADER = /* glsl */ `
  attribute vec2 panelSize;
  attribute vec4 frameRegion;
  attribute vec3 driftAlong;
  attribute vec3 driftAcross;
  attribute vec2 driftTiming;
  attribute vec2 tiltAmounts;
  uniform float seconds;
  uniform float midDrive;
  uniform float trebleDrive;
  varying vec2 frameCoordinate;
  varying float brightness;

  void main() {
    vec2 corner = position.xy * panelSize;
    float midAngle = tiltAmounts.x * midDrive;
    float trebleAngle = tiltAmounts.y * trebleDrive;
    vec3 rocked = vec3(corner.x, corner.y * cos(midAngle), corner.y * sin(midAngle));
    vec3 tilted = vec3(
      rocked.x * cos(trebleAngle) + rocked.z * sin(trebleAngle),
      rocked.y,
      rocked.z * cos(trebleAngle) - rocked.x * sin(trebleAngle)
    );
    float driftAngle = seconds * driftTiming.x + driftTiming.y;
    vec3 drift = driftAlong * sin(driftAngle) + driftAcross * cos(driftAngle);
    vec4 placed = instanceMatrix * vec4(tilted, 1.0);
    vec4 viewPosition = modelViewMatrix * vec4(placed.xyz + drift, 1.0);
    frameCoordinate = frameRegion.xy + uv * frameRegion.zw;
    // Far panels are a little darker, for depth; none is ever dim.
    brightness = mix(1.0, 0.62, smoothstep(3.0, 9.0, length(viewPosition.xyz)));
    gl_Position = projectionMatrix * viewPosition;
  }
`;

// Each panel's region lies inside the frame, so the clamped edges are never reached and no
// mirroring is needed. Butterchurn's output is already display-encoded: it passes through as is.
const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D map;
  varying vec2 frameCoordinate;
  varying float brightness;
  void main() {
    gl_FragColor = vec4(texture2D(map, frameCoordinate).rgb * brightness, 1.0);
  }
`;

function instancedAttribute(panels: readonly ShardPanel[], values: (panel: ShardPanel) => readonly number[]) {
  const itemSize = panels.length > 0 ? values(panels[0]).length : 1;
  return new THREE.InstancedBufferAttribute(new Float32Array(panels.flatMap((panel) => [...values(panel)])), itemSize);
}

/** One unit quad drawn once per panel; everything that differs between panels is an instanced attribute. */
function createShardGeometry(panels: readonly ShardPanel[]): THREE.PlaneGeometry {
  const geometry = new THREE.PlaneGeometry(1, 1);
  geometry.setAttribute("panelSize", instancedAttribute(panels, (panel) => [panel.width, panel.height]));
  geometry.setAttribute("frameRegion", instancedAttribute(panels, (panel) => panel.region));
  geometry.setAttribute("driftAlong", instancedAttribute(panels, (panel) => panel.driftAlong));
  geometry.setAttribute("driftAcross", instancedAttribute(panels, (panel) => panel.driftAcross));
  geometry.setAttribute("driftTiming", instancedAttribute(panels, (panel) => [panel.driftRate, panel.driftPhase]));
  geometry.setAttribute("tiltAmounts", instancedAttribute(panels, (panel) => [panel.midTilt, panel.trebleTilt]));
  return geometry;
}

/** The resting pose of each panel, written once: the instance matrices are never touched again. */
function writeRestingPoses(mesh: THREE.InstancedMesh, panels: readonly ShardPanel[]): void {
  const pose = new THREE.Matrix4();
  for (const [index, panel] of panels.entries()) {
    pose.makeBasis(
      new THREE.Vector3(...panel.right),
      new THREE.Vector3(...panel.up),
      new THREE.Vector3(...panel.normal),
    );
    pose.setPosition(...panel.centre);
    mesh.setMatrixAt(index, pose);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

/** Flat panels floating round the viewer, each showing its own part of the MilkDrop frame. */
export const createShardsScene: SceneFactory = ({ texture }) => {
  const panels = generateShardLayout(SHARD_COUNT, SHARD_SEED);
  const uniforms = {
    map: { value: texture },
    seconds: { value: 0 },
    midDrive: { value: 0 },
    trebleDrive: { value: 0 },
  };
  // Opaque with the depth buffer on, so nearer panels cover farther ones whatever the draw order.
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: true,
  });
  const geometry = createShardGeometry(panels);
  const mesh = new THREE.InstancedMesh(geometry, material, panels.length);
  writeRestingPoses(mesh, panels);
  // The shader moves the panels and a headset has two cameras, so three.js's culling would be wrong.
  mesh.frustumCulled = false;

  const anchor = createAnchor(mesh);
  // Start at average loudness, the resting pose, so the first frames do not swing in from nowhere.
  let smoothedMid = 1;
  let smoothedTreble = 1;

  return {
    name: "shards",
    object: mesh,
    update(frame) {
      anchor(frame);
      smoothedMid = smoothLevel(smoothedMid, frame.levels.mid, frame.delta, LEVEL_SMOOTHING_SECONDS);
      smoothedTreble = smoothLevel(smoothedTreble, frame.levels.treble, frame.delta, LEVEL_SMOOTHING_SECONDS);
      uniforms.seconds.value = frame.seconds;
      uniforms.midDrive.value = tiltDrive(smoothedMid);
      uniforms.trebleDrive.value = tiltDrive(smoothedTreble);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
};
