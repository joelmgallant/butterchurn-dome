import * as THREE from "three";

const WIDTH_PX = 1024;
const HEIGHT_PX = 192;
const WIDTH_M = 1.2;
const DISTANCE_M = 2;
const DROP_M = 0.55;
/** How long the panel stays up after a preset change when it is not pinned. */
const FLASH_MS = 4_000;

export interface HudContent {
  title: string;
  detail: string;
}

/** A head-locked text panel: flashes on preset changes, or stays up when pinned. */
export function createHud(pinnedAtStart: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH_PX;
  canvas.height = HEIGHT_PX;
  const context = canvas.getContext("2d")!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthTest: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(WIDTH_M, (WIDTH_M * HEIGHT_PX) / WIDTH_PX), material);
  mesh.position.set(0, -DROP_M, -DISTANCE_M);
  mesh.renderOrder = 1;

  let pinned = pinnedAtStart;
  let flashUntil = 0;
  let drawn = "";

  function draw(content: HudContent) {
    context.clearRect(0, 0, WIDTH_PX, HEIGHT_PX);
    context.fillStyle = "rgba(0, 0, 0, 0.6)";
    context.beginPath();
    context.roundRect(0, 0, WIDTH_PX, HEIGHT_PX, 28);
    context.fill();
    context.fillStyle = "#ffffff";
    context.font = "600 44px system-ui, sans-serif";
    context.fillText(content.title, 36, 78, WIDTH_PX - 72);
    context.fillStyle = "#c8c8c8";
    context.font = "34px system-ui, sans-serif";
    context.fillText(content.detail, 36, 142, WIDTH_PX - 72);
    texture.needsUpdate = true;
  }

  return {
    mesh,
    togglePinned() {
      pinned = !pinned;
    },
    flash(now: number) {
      flashUntil = now + FLASH_MS;
    },
    /** Call once per frame; redraws only when the text changes. */
    update(now: number, content: HudContent) {
      mesh.visible = pinned || now < flashUntil;
      if (!mesh.visible) return;
      const key = `${content.title}\n${content.detail}`;
      if (key === drawn) return;
      drawn = key;
      draw(content);
    },
  };
}
