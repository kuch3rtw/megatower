import Phaser from 'phaser';
import { sceneHeight, sceneWidth } from './scene-art';
import type { Tower } from './scene';
import { installSceneMetrics } from './scene-metrics';

export function mountTowerScene(parent: HTMLElement, scene: Tower, isRunning: () => boolean) {
  const frameLimit = window.matchMedia('(pointer: coarse)').matches ? 30 : 60;
  const phaser = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: sceneWidth,
    height: sceneHeight,
    scale: { mode: Phaser.Scale.NONE },
    fps: { target: frameLimit, limit: frameLimit },
    input: { activePointers: 2 },
    scene,
    transparent: true,
    pixelArt: true
  });

  const stopMetrics = import.meta.env.DEV && new URLSearchParams(location.search).has('perf')
    ? installSceneMetrics(phaser, isRunning)
    : undefined;

  const resize = new ResizeObserver(([entry]) => {
    const width = Math.round(entry.contentRect.width);
    const height = Math.round(entry.contentRect.height);
    if (width > 0 && height > 0 && (phaser.scale.width !== width || phaser.scale.height !== height)) {
      phaser.scale.resize(width, height);
    }
  });
  resize.observe(parent);

  return () => {
    stopMetrics?.();
    resize.disconnect();
    phaser.destroy(true);
  };
}
