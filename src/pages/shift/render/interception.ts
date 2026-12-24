import { dist, pt, same, type Game, type Interception } from '../../../entities/shift';
import { guardFor } from '../runtime/guard';
import type { SurfaceLayer } from './surface';
import type { PaintLayer } from './paint';

export function paintInterception(surface: SurfaceLayer, paint: PaintLayer, g: Game,
  plan: Interception, selected: boolean) {
  const { screen, output: { c }, mint, camera } = surface;
  const guard = guardFor(g, plan.id)!;
  const { stop, cell } = plan;
  const ink = '#061521', tint = '#97dfff';
  c.save();
  c.lineCap = c.lineJoin = 'round';
  if (selected) {
    const p = screen(cell);
    const r = Math.max(12, 81 * camera.s);
    c.beginPath();
    c.moveTo(p.x - r, p.y);
    c.lineTo(p.x, p.y - r / 2);
    c.lineTo(p.x + r, p.y);
    c.lineTo(p.x, p.y + r / 2);
    c.closePath();
    c.fillStyle = mint + '55';
    c.fill();
    c.lineWidth = 5;
    c.strokeStyle = ink;
    c.stroke();
    c.lineWidth = 2;
    c.strokeStyle = mint;
    c.stroke();
  }
  if (!same(guard.pos, stop.p)) {
    const start = screen(guard.pos);
    c.beginPath();
    c.moveTo(start.x, start.y);
    for (const sample of plan.path) {
      if (sample.time <= g.time) continue;
      const p = screen(sample.p);
      c.lineTo(p.x, p.y);
    }
    c.setLineDash([1, 5]);
    c.lineWidth = 4;
    c.strokeStyle = ink;
    c.stroke();
    c.lineWidth = 2;
    c.strokeStyle = tint;
    c.stroke();
    c.setLineDash([]);
    const p = screen(stop.p);
    const dx = Math.sin(stop.face), dy = Math.cos(stop.face);
    const ahead = (d: number, side = 0) => screen(pt(stop.p.x + dx*d + dy*side, stop.p.y + dy*d - dx*side));
    const tip = ahead(1.05);
    for (const [color, width] of [[ink, 5], [tint, 2]] as const) {
      for (const from of [p, ahead(.68, -.23), ahead(.68, .23)]) paint.line(from, tip, color, width);
    }
    // A translucent outline with an activity glyph above the future post.
    const size = Math.min(1.35, Math.max(.8, camera.s * 4));
    c.translate(p.x, p.y);
    c.scale(size, size);
    c.strokeStyle = tint;
    c.fillStyle = '#124965b8';
    c.lineWidth = 1.5;
    c.beginPath();
    c.roundRect(-6, -38, 12, 11, 4);
    c.roundRect(-8, -25, 16, 15, 4);
    c.roundRect(-6, -10, 4, 10, 2);
    c.roundRect(2, -10, 4, 10, 2);
    c.fill();
    c.stroke();
    c.translate(0, -49);
    paint.dot(pt(0, 0), 9, ink);
    c.beginPath();
    if (stop.activity === 'reader' || stop.activity === 'tablet') {
      c.roundRect(-5, -4, 10, 8, 1);
      c.moveTo(-5, -1);
      c.lineTo(5, -1);
    } else if (stop.activity === 'inspect') {
      c.arc(-1, -1, 3.5, 0, Math.PI * 2);
      c.moveTo(2, 2);
      c.lineTo(5, 5);
    } else {
      c.moveTo(-6, 0);
      c.quadraticCurveTo(0, -7, 6, 0);
      c.quadraticCurveTo(0, 7, -6, 0);
      c.moveTo(1, 0);
      c.arc(0, 0, 1, 0, Math.PI * 2);
    }
    c.stroke();
  } else if (dist(g.player.pos, cell) < .1) {
    paint.ring(screen(cell), 9 + Math.sin(g.time * 8), mint);
  }
  c.restore();
}
