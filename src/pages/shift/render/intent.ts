import { previewTrace, previewTarget } from '../../../shared/ren/walk';
import { guardFor } from '../runtime/guard';
import { ventScreen } from '../ventilation';
import { hall, vault, pt, type Game, type Point } from '../../../entities/shift';
import type { Intent } from '../runtime/intent';
import type { GeometryLayer } from './geometry';
import type { PaintLayer } from './paint';
import type { SurfaceLayer } from './surface';

export function createIntentPainter(surface: SurfaceLayer, geometry: GeometryLayer, paint: PaintLayer) {
  const { screen, output, mint, amber, camera } = surface;
  const { reader, liftPanel, receivingReader, picking, markerHeight, badgePoint } = geometry;
  const { label, ring, dot, line } = paint;
  const ink = '#061521';
  const vaultTiles = hall.tiles.filter(p => vault(p) && hall.open(p));
  return function paintIntent(g: Game, { steps, label: text, target, blocked, guard, walkOnly, cursor }: Intent, arcOpen: boolean) {
    const { c } = output;
    c.save();
    c.lineJoin = c.lineCap = 'round';
    const color = blocked ? amber : mint;
    const floor = g.ventilation.inside ? (p: typeof g.player.pos) => ventScreen(screen, p) : screen;
    const start = g.zone.warehouse ? screen(g.player.pos, g.lift.platformHeight) : floor(g.player.pos);
    // Mark floor centres even when the shutter or a stack covers the tile.
    if (cursor && g.zone.warehouse && vault(cursor) && hall.contains(cursor)) {
      const r = Math.max(3, camera.s * 17);
      c.beginPath();
      for (const tile of vaultTiles) {
        if (tile.x === cursor.x && tile.y === cursor.y) continue;
        const { x, y } = screen(tile);
        c.moveTo(x-r, y);
        c.lineTo(x, y-r*.55);
        c.lineTo(x+r, y);
        c.lineTo(x, y+r*.55);
        c.closePath();
      }
      c.lineWidth = 2.8;
      c.strokeStyle = '#061521ad';
      c.stroke();
      c.lineWidth = 1.15;
      c.strokeStyle = '#d6f6ffcf';
      c.stroke();
    }
    let anchor = start;
    if (steps) {
      anchor = previewTrace(c,start,steps,floor);
      previewTarget(c,anchor);
    }
    if (cursor && !steps) previewTarget(c, floor(cursor), false);
    if (guard) {
      const npc = guardFor(g, guard.id)!;
      const foot = screen(npc.pos);
      const ahead = (distance: number, side = 0) => {
        const dx = Math.sin(npc.heading), dy = Math.cos(npc.heading);
        return screen(pt(npc.pos.x + distance * dx + side * dy, npc.pos.y + distance * dy - side * dx));
      };
      const tip = ahead(1.05);
      const draw = (points: Point[], tint: string, width: number) => {
        c.beginPath();
        for (const p of points) c.lineTo(p.x, p.y);
        c.strokeStyle = ink;
        c.lineWidth = width + 3;
        c.stroke();
        c.strokeStyle = tint;
        c.lineWidth = width;
        c.stroke();
      };
      const red = '#ff7865';
      draw([foot, tip], red, 2);
      draw([ahead(.66, -.24), tip, ahead(.66, .24)], red, 2.5);
      for (const cell of guard.disabled || walkOnly ? [] : guard.rear) {
        const p = screen(cell);
        const r = Math.max(9, 64 * camera.s);
        draw([pt(p.x-r,p.y),pt(p.x,p.y-r/2),pt(p.x+r,p.y),pt(p.x,p.y+r/2),pt(p.x-r,p.y)], mint, 1.6);
      }
      for (const cell of steps && !walkOnly ? guard.danger : []) {
        const p = screen(cell);
        ring(p, 8, ink, 5);
        ring(p, 8, red, 2.5);
        dot(p, 2.5, red);
      }
      const pin = badgePoint(npc.pos, npc.heading, npc.badgeLift(g));
      if (npc.badge(g) && !guard.inspect && !guard.disabled && !walkOnly) {
        const tint = guard.id === 'watch' ? '#65e2ff' : amber;
        const { left, total } = guard.window;
        const available = guard.rear.length && !npc.scanning && !(guard.id === 'patrol' && g.reader.cardCheck);
        const radius = available ? 11 + 1.6 * Math.sin(g.time * 9) : 10;
        if (available) paint.glow(pin, radius + 8, mint + '70');
        c.beginPath();
        c.arc(pin.x, pin.y, radius, 0, Math.PI * 2);
        c.strokeStyle = ink;
        c.lineWidth = 5;
        c.stroke();
        if (left > 0) {
          c.beginPath();
          c.arc(pin.x, pin.y, radius, -Math.PI / 2, Math.PI * (2 * left / total - .5));
        }
        c.strokeStyle = available ? mint : tint;
        c.lineWidth = 2.5;
        c.stroke();
      }
    }
    if (target) {
      if (target === 'door') anchor = reader();
      else if (target === 'lift') anchor = liftPanel(g);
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
      if (!arcOpen && target === 'cart' && !blocked) {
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
