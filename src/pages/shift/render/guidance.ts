import { cardMount, fixed, pt, seconds, type Game, type Point } from '../../../entities/shift';
import { terminalScreen } from '../ventilation';
import type { FrameOptions } from './frame-options';
import type { PaintLayer } from './paint';
import type { SurfaceLayer } from './surface';

const ink = '#061521';

export function paintGuidance(surface: SurfaceLayer, paint: PaintLayer, g: Game, clock: number,
  { intro, effect }: FrameOptions) {
  const move = effect?.move;
  const response = g.events.response;
  if (intro === 'hall' && response && seconds(g.time - response.time) < 1.8) intro = undefined;
  if (!intro && !move) return;
  const { screen, output: { c }, mint, amber, red, camera } = surface;
  const { line, dot, shield, label, ring } = paint;
  c.save();
  c.lineCap = c.lineJoin = 'round';
  if (intro) {
    const pulse = Math.sin(clock / 190);
    if (intro === 'hall') {
      const locker = screen(pt(.6, 3.8), 1.1);
      dot(locker, 9 + pulse, ink);
      shield(locker);
      for (const [p, dy] of [[screen(fixed.rail, 1.06), -3], [screen(pt(fixed.tunnel.x, fixed.tunnel.y + .54), .72), 3]] as const) {
        if (dy < 0 && g.watch?.talking) continue;
        dot(p, 9 + pulse, ink);
        for (const y of [-2, 2]) {
          const tip = pt(p.x, p.y + y + dy / 2);
          for (const dx of [-4, 4]) line(pt(p.x + dx, tip.y - dy), tip, mint, 1.7);
        }
      }
    } else {
      const bay = intro === 'bay';
      const card = bay && !g.vault.hasCard && !g.vault.doorLocked;
      const wires = !bay && g.security.circuit === 'armed';
      const title = bay ? card ? 'В коробе карта от хранилища №09' : 'Приёмка · Выход на склад №10'
        : wires ? 'B1 · Кабель отключает лазеры К-17' : 'B1 · Вентиляция';
      const frame = camera.frame;
      label(pt(frame.x + frame.width / 2, frame.y + 19), title, mint);
      if (card || wires) {
        const p = card ? screen(cardMount.p, cardMount.height) : terminalScreen(screen);
        c.beginPath();
        c.arc(p.x, p.y, 13 + 2 * pulse, 0, Math.PI * 2);
        c.strokeStyle = ink;
        c.lineWidth = 5;
        c.stroke();
        c.strokeStyle = amber;
        c.lineWidth = 2;
        c.stroke();
      }
    }
  }
  if (move) {
    const { kind, from, to } = move;
    const color = effect.warning ? red : amber;
    const height = kind === 'cart' ? 1.65 : kind === 'barrel' ? 1.02 : 0;
    const a = screen(from, height), b = screen(to, height);
    if (height) {
      // The translucent volume is projected in world space, just like the prop.
      const base = screen(to);
      const r = camera.s * (kind === 'cart' ? 86 : 61);
      c.fillStyle = color + '42';
      c.strokeStyle = color;
      c.lineWidth = 1.5;
      c.setLineDash([4, 3]);
      c.beginPath();
      c.moveTo(b.x - r, b.y);
      c.lineTo(base.x - r, base.y);
      if (kind === 'cart') c.lineTo(base.x, base.y + r / 2);
      else c.ellipse(base.x, base.y, r, r / 2, 0, Math.PI, 0, true);
      c.lineTo(base.x + r, base.y);
      c.lineTo(b.x + r, b.y);
      if (kind === 'cart') c.lineTo(b.x, b.y - r / 2);
      else c.ellipse(b.x, b.y, r, r / 2, 0, 0, Math.PI, true);
      c.closePath();
      c.fill();
      c.stroke();
      if (kind === 'cart') {
        const front = pt(b.x, b.y + r / 2);
        for (const dx of [-r, r]) line(front, pt(b.x + dx, b.y), color);
        line(front, pt(base.x, base.y + r / 2), color);
      } else ring(b, r, color);
      c.setLineDash([]);
    } else {
      ring(b, 10, ink, 5);
      ring(b, 10, color, 2);
    }
    const mid = pt((a.x + b.x) / 2, (a.y + b.y) / 2 - (kind === 'rail' ? 45 : 0));
    const angle = Math.atan2(b.y - mid.y, b.x - mid.x);
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.quadraticCurveTo(mid.x, mid.y, b.x, b.y);
    for (const side of [-.65, .65]) {
      c.moveTo(b.x, b.y);
      c.lineTo(b.x - 8 * Math.cos(angle + side), b.y - 8 * Math.sin(angle + side));
    }
    c.strokeStyle = ink;
    c.lineWidth = 6;
    c.stroke();
    c.strokeStyle = color;
    c.lineWidth = 3;
    c.stroke();
  }
  c.restore();
}
