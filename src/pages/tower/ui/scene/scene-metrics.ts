import Phaser from 'phaser';

const sampleDurationMs = 10_000;

function percentile95(samples: number[]) {
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * 0.95) - 1]?.toFixed(1) ?? '—';
}

export function installSceneMetrics(game: Phaser.Game, isRunning: () => boolean) {
  const frameIntervals: number[] = [];
  const stepDurations: number[] = [];
  let startedAt = 0;
  let stepStartedAt = 0;
  let previousFrame = 0;
  let running = false;

  function beforeStep() {
    stepStartedAt = performance.now();
  }

  function afterRender(renderer: unknown) {
    if (!renderer || document.hidden) return;
    const now = performance.now();
    const currentRunning = isRunning();
    if (!startedAt || currentRunning !== running || (previousFrame && now - previousFrame > 1000)) {
      running = currentRunning;
      startedAt = now;
      previousFrame = 0;
      frameIntervals.length = 0;
      stepDurations.length = 0;
    }
    if (previousFrame) frameIntervals.push(now - previousFrame);
    previousFrame = now;
    if (stepStartedAt) stepDurations.push(now - stepStartedAt);
    const elapsed = now - startedAt;
    if (elapsed < sampleDurationMs) return;

    const heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize;
    const heapInfo = heap === undefined ? '' : `, JS heap ${(heap / 2 ** 20).toFixed(1)} MiB`;
    console.info(`[tower perf] ${running ? 'shift' : 'idle'}: ${(frameIntervals.length * 1000 / elapsed).toFixed(1)} FPS, `
      + `frame p95 ${percentile95(frameIntervals)} ms, step + render p95 ${percentile95(stepDurations)} ms${heapInfo}`);
    startedAt = now;
    frameIntervals.length = 0;
    stepDurations.length = 0;
  }

  game.events.on(Phaser.Core.Events.PRE_STEP, beforeStep);
  game.events.on(Phaser.Core.Events.POST_RENDER, afterRender);
  return () => {
    game.events.off(Phaser.Core.Events.PRE_STEP, beforeStep);
    game.events.off(Phaser.Core.Events.POST_RENDER, afterRender);
  };
}
