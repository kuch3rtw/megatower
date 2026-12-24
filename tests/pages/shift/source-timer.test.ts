import { expect, it } from 'vitest';
import { pt } from '../../../src/entities/shift';
import { timerPosition } from '../../../src/pages/shift/source-timer';

it.each([[320, 568, 126, 129, 142, 318], [390, 844, 126, 285, 170, 493]])(
  'keeps the rattle timer clear of the barrel menu at width %i', (width, height, x, y, sx, sy) => {
    const frame = { x: 0, y: 120, width, height: height - 220 };
    const arc = { x, y, below: false, target: pt(sx - 70, sy + 15) };
    const p = timerPosition(pt(sx, sy), 40, frame, arc, [pt(sx + 16, sy - 40)]);
    if (!p) throw new Error('No visible timer');
    expect(p.x).toBeGreaterThanOrEqual(40);
    expect(p.x).toBeLessThanOrEqual(width - 40);
    expect(p.y).toBeGreaterThan(y + 174);
    expect(Math.abs(p.x - arc.target.x) > 65 || Math.abs(p.y - arc.target.y) > 37).toBe(true);
  });
