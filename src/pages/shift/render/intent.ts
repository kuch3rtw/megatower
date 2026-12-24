import { ventScreen } from '../ventilation';
import { pt, type Game } from '../../../entities/shift';
import type { Intent } from '../runtime/intent';
import type { GeometryLayer } from './geometry';
import type { PaintLayer } from './paint';
import type { SurfaceLayer } from './surface';

export function createIntentPainter(surface: SurfaceLayer, geometry: GeometryLayer, paint: PaintLayer) {
  const { screen, output, mint, amber, camera } = surface;
  const { reader, receivingReader, picking, markerHeight, badgePoint } = geometry;
  const { label, ring, dot, line } = paint;
  const ink = '#061521';
  return function paintIntent(g: Game, { steps, label: text, target, blocked }: Intent) {
    const { c } = output;
    c.save();
    c.lineJoin = c.lineCap = 'round';
    const color = blocked ? amber : mint;
    const floor = g.ventilation.inside ? (p: typeof g.player.pos) => ventScreen(screen, p) : screen;
    const start = g.zone.warehouse ? screen(g.player.pos, g.lift.platformHeight) : floor(g.player.pos);
    let anchor = start;
    if (steps) {
      c.beginPath();
      c.moveTo(start.x, start.y);
      for (const cell of steps) {
        anchor = floor(cell);
        c.lineTo(anchor.x, anchor.y);
      }
      c.strokeStyle = '#061521d9';
      c.lineWidth = 5;
      c.stroke();
      c.strokeStyle = mint;
      c.lineWidth = 2.5;
      c.setLineDash([6, 4]);
      c.stroke();
      c.setLineDash([]);
      ring(anchor, 11, ink, 5);
      ring(anchor, 11, mint, 2);
      dot(anchor, 3, mint);
    }
    if (target) {
      if (target === 'door') anchor = reader();
      else if (target === '10') anchor = receivingReader(g);
      else if (target === 'card') anchor = badgePoint(g.patrolGuard.pos, g.patrolGuard.heading, g.reader.cardCheck);
      else if (target === 'cart') anchor = picking.visibleGrip ?? screen(g.props.cart);
      else anchor = screen(g.targets.at(target), markerHeight(g, target));
      c.beginPath();
      c.arc(anchor.x, anchor.y, 13, 0, Math.PI * 2);
      c.lineWidth = 5;
      c.strokeStyle = ink;
      c.stroke();
      c.lineWidth = 2;
      c.strokeStyle = color;
      c.setLineDash([14, 6.42]);
      c.stroke();
      c.setLineDash([]);
      if (target === 'cart' && !blocked) {
        const tip = pt(anchor.x + 36, anchor.y + 18);
        for (const [tint, width] of [[ink, 6], [mint, 2.5]] as const) {
          line(pt(anchor.x + 13, anchor.y + 6.5), tip, tint, width);
          line(pt(tip.x - 9, tip.y + 2), tip, tint, width);
          line(pt(tip.x - 4, tip.y - 9), tip, tint, width);
        }
      }
    }
    const frame = camera.frame;
    if (text) label(pt(frame.x + frame.width / 2, frame.y + 20), text, color);
    c.restore();
  };
}
