import { accessInfo } from '../access';
import { pt, type Game } from '../../../entities/shift';
import type { FrameOptions } from './frame-options';
import type { GeometryLayer } from './geometry';
import type { PaintLayer } from './paint';
import type { SurfaceLayer } from './surface';

export function createAccessPainter(surface: SurfaceLayer, geometry: GeometryLayer, paint: PaintLayer) {
  const { camera, output, amber, red, between } = surface;
  const { reader, receivingReader, badgePoint } = geometry;
  const { dot } = paint;
  const { screen } = surface;
  const ink = '#061521';
  return function paintAccess(g: Game, clock: number, options: FrameOptions) {
    const id = options.access ?? (options.intro === 'hall' ? g.watch?.speech(g.time)?.cue : undefined);
    const phase = clock / 1000;
    if (!id) return;
    const { blocked, ready, owner, sentry } = accessInfo(g, id);
    const color = blocked ? red : id === '09' ? amber : '#65e2ff';
    const lock = id === '09' ? reader() : receivingReader(g);
    const c = output.c;
    c.save();
    if (ready && !blocked) {
      // The reader already shows its state. Only identify the guard behind the warning.
      if (sentry && options.access && options.showAdvice !== false && sentry.inside === g.door10.inside) {
        const head = screen(sentry.pos, 2.25);
        const pin = pt(head.x, head.y - 8);
        dot(pin, 8, ink);
        dot(pin, 6.5, red);
        c.fillStyle = ink;
        c.textAlign = 'center';
        c.font = '900 12px system-ui';
        c.fillText('!', pin.x, pin.y + 4);
      }
      c.restore();
      return;
    }
    const radius = 14 + 2 * Math.sin(phase * 5);
    if (owner && options.showAdvice !== false) {
      const pin = badgePoint(owner.pos, owner.heading, owner.badgeLift(g));
      const d = Math.hypot(pin.x - lock.x, pin.y - lock.y);
      if (d > 36 && camera.contains(pin) && camera.contains(lock)) {
        const a = between(pin, lock, 12 / d), b = between(lock, pin, 16 / d);
        c.setLineDash([3, 5]);
        c.lineDashOffset = -phase * 18;
        paint.line(a, b, '#031321', 4);
        paint.line(a, b, color, 2);
        c.setLineDash([]);
        dot(between(a, b, phase % 1), 3, color);
      }
      // A miniature card follows the belt, even while the guard turns.
      c.fillStyle = '#061521';
      c.strokeStyle = color;
      c.lineWidth = 1.6;
      c.beginPath();
      c.roundRect(pin.x - 12, pin.y - 8, 24, 16, 3);
      c.fill();
      c.stroke();
      c.fillStyle = color;
      c.fillRect(pin.x - 10, pin.y - 5, 3, 10);
      c.textAlign = 'center';
      c.font = '800 11px system-ui';
      c.fillText(id, pin.x + 2, pin.y + 4);
    }
    c.beginPath();
    c.arc(lock.x, lock.y, radius, 0, Math.PI * 2);
    c.strokeStyle = '#031321';
    c.lineWidth = 5;
    c.stroke();
    c.strokeStyle = color;
    c.lineWidth = 2;
    c.stroke();
    c.restore();
  };
}
