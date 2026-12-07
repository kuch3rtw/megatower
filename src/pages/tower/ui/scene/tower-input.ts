import type Phaser from 'phaser';
import type { Point } from './scene-art';
import type { TowerCamera } from './tower-camera';

export function bindTowerInput(
  scene: Phaser.Scene,
  camera: TowerCamera,
  pickFurniture: (point: Point, dragging?: boolean) => boolean,
  onSelect: (point: Point) => void
) {
  const { input, cameras } = scene;
  let drag: { id: number; x: number; y: number; moved: boolean; left: boolean; furniture: boolean } | undefined;
  let pinchDistance: number | undefined;

  function updatePinch() {
    const { pointer1, pointer2 } = input;
    if (!pointer1.isDown || !pointer2.isDown) {
      return false;
    }
    drag = undefined;
    const distance = Math.hypot(pointer1.x - pointer2.x, pointer1.y - pointer2.y);
    if (pinchDistance && distance > 0) {
      camera.pinchBy(distance / pinchDistance, (pointer1.x + pointer2.x) / 2, (pointer1.y + pointer2.y) / 2);
    }
    pinchDistance = distance || undefined;
    return true;
  }

  function wheel(pointer: Phaser.Input.Pointer, _objects: unknown, _x: number, y: number) {
    camera.zoomBy(-y * 0.0007, pointer.x, pointer.y);
  }

  function down(pointer: Phaser.Input.Pointer) {
    if (updatePinch()) return;
    if (pointer.button === 0 || pointer.button === 1) {
      const furniture = pointer.button === 0 && pickFurniture(cameras.main.getWorldPoint(pointer.x, pointer.y));
      drag = { id: pointer.id, x: pointer.x, y: pointer.y, moved: false, left: pointer.button === 0, furniture };
    }
  }

  function move(pointer: Phaser.Input.Pointer) {
    if (updatePinch() || !drag || drag.id !== pointer.id || !pointer.isDown) return;
    if (drag.furniture) {
      pickFurniture(cameras.main.getWorldPoint(pointer.x, pointer.y), true);
      return;
    }
    const dx = pointer.x - drag.x;
    const dy = pointer.y - drag.y;
    if (drag.moved || Math.hypot(dx, dy) >= 7) {
      camera.panBy(dx, dy);
      drag.x = pointer.x;
      drag.y = pointer.y;
      drag.moved = true;
    }
  }

  function up(pointer: Phaser.Input.Pointer) {
    const previous = drag;
    clearGesture();
    if (previous?.id === pointer.id && previous.left && !previous.moved && !previous.furniture) {
      onSelect(cameras.main.getWorldPoint(pointer.x, pointer.y));
    }
  }

  function clearGesture() {
    pinchDistance = undefined;
    drag = undefined;
  }

  input.on('wheel', wheel);
  input.on('pointerdown', down);
  input.on('pointermove', move);
  input.on('pointerup', up);
  input.on('pointerupoutside', clearGesture);

  return {
    isPanning: () => Boolean(drag?.moved),
    dispose: () => {
      input.off('wheel', wheel);
      input.off('pointerdown', down);
      input.off('pointermove', move);
      input.off('pointerup', up);
      input.off('pointerupoutside', clearGesture);
      clearGesture();
    }
  };
}
