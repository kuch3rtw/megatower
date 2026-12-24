import { dist, pt, type Point } from '../../entities/shift';
import type { FrameOptions } from './render/frame-options';

// Keep the timer close to the source, reserving the card and the buttons as a unit.
export function timerPosition(source: Point, half: number, frame: Point & { width: number; height: number },
  arc: FrameOptions['arc'], markers: readonly Point[]): Point | undefined {
  const x = (n: number) => Math.max(frame.x + half + 3, Math.min(n, frame.x + frame.width - half - 3));
  const y = (n: number) => Math.max(frame.y + 14, Math.min(n, frame.y + frame.height - 14));
  const points = [pt(source.x, source.y - 32), pt(source.x - half - 18, source.y - 12),
    pt(source.x + half + 18, source.y - 12), pt(source.x, source.y + 34)];
  for (const dy of [-52, 52, -80, 80]) {
    for (const dx of [0, -half - 12, half + 12]) points.push(pt(source.x + dx, source.y + dy));
  }
  if (arc) points.push(pt(source.x, arc.y - 18), pt(source.x, arc.y + 178),
    pt(arc.x - 132 - half, source.y), pt(arc.x + 132 + half, source.y));
  return points.map(p => pt(x(p.x), y(p.y))).filter(p =>
    (!arc?.target || Math.abs(p.x - arc.target.x) > half + 25 || Math.abs(p.y - arc.target.y) > 37) &&
    (!arc || Math.abs(p.x - arc.x) > 126 + half || p.y < arc.y - 14 || p.y > arc.y + 174) &&
    (Math.abs(p.x - source.x) > half + 5 || Math.abs(p.y - source.y) > 17) &&
    markers.every(m => Math.abs(m.x - p.x) > half + 17 || Math.abs(m.y - p.y) > 28))
    .sort((a, b) => dist(a, source) - dist(b, source))[0];
}
