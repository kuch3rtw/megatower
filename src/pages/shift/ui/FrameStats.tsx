import { createSnapshot } from '../../../shared/lib/snapshot';

const stats = createSnapshot({ label: '' });

// Opt-in diagnostics. Use raw timestamps, since simulation deltas are capped.
export function createFrameSampler() {
  let last = 0;
  const intervals: number[] = [];
  return (now: number, continuous: boolean) => {
    if (!continuous) {
      intervals.length = 0;
      last = 0;
      stats.publish({ label: '' });
      return;
    }
    if (last) intervals.push(now - last);
    last = now;
    if (intervals.length < 120) return;
    const fps = 1000 * intervals.length / intervals.reduce((sum, dt) => sum + dt, 0);
    const p95 = intervals.sort((a, b) => a - b)[113];
    stats.publish({ label: fps.toFixed(1) + ' FPS · p95 ' + p95.toFixed(1) + ' мс' });
    intervals.length = 0;
  };
}

export function FrameStats() {
  const { label } = stats.useSnapshot();
  return label ? <div aria-hidden="true" style={{
    position: 'fixed', top: '20%', left: 0, background: '#09131dee', padding: 6,
    font: '12px monospace', color: '#79f1da', pointerEvents: 'none',
  }}>{label}</div> : null;
}
