import { pt, type Point } from '../../../entities/shift';
import type { SurfaceLayer } from './surface';
import type { GeometryLayer } from './geometry';

export type PaintLayer = ReturnType<typeof createPaintLayer>;

export function createPaintLayer(surfaceLayer: SurfaceLayer, geometryLayer: GeometryLayer) {
  const { camera, mint, output } = surfaceLayer;
  const { tags } = geometryLayer;

  function line(a: Point, b: Point, color: string, w = 1.5, ctx = output.c) {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.stroke();
  }
  function dot(p: Point, r: number, col: string) {
    output.c.fillStyle = col;
    output.c.beginPath();
    output.c.arc(p.x, p.y, r, 0, Math.PI * 2);
    output.c.fill();
  }
  function glow(p: Point, r: number, color: string, ctx: CanvasRenderingContext2D = output.c) {
    const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    grad.addColorStop(0, color);
    grad.addColorStop(1, color.slice(0, 7) + '00');
    ctx.fillStyle = grad;
    ctx.fillRect(p.x - r, p.y - r, 2 * r, 2 * r);
  }
  function ring(p: Point, r: number, color: string, w = 1.6) {
    output.c.beginPath();
    output.c.ellipse(p.x, p.y, r, r * 0.5, 0, 0, Math.PI * 2);
    output.c.strokeStyle = color;
    output.c.lineWidth = w;
    output.c.stroke();
  }
  function label(p: Point, text: string, color: string, anchor?: Point) {
    output.c.font = '600 12px -apple-system, sans-serif';
    output.c.textAlign = 'center';
    const w = output.c.measureText(text).width + 18;
    const frame = camera.frame;
    const x = Math.max(frame.x + w / 2 + 2, Math.min(frame.x + frame.width - w / 2 - 2, p.x));
    const top = frame.y + 14,
      bottom = frame.y + frame.height - 14;
    let y = Math.max(top, Math.min(bottom, p.y));
    // A label is also a tap target. Move it to the nearest free row before
    // drawing its leader and registering the actual clickable rectangle.
    if (anchor) {
      const near = [...tags.values()].filter((t) => Math.abs(t.x - x) < t.half + w / 2 + 4);
      const free = (v: number) => v >= top && v <= bottom && near.every((t) => Math.abs(t.y - v) >= 28);
      if (!free(y)) {
        let delta = Infinity;
        for (const t of near) {
          for (const v of [t.y + 29, t.y - 29]) {
            if (Math.abs(v - p.y) < delta && free(v)) {
              delta = Math.abs(v - p.y);
              y = v;
            }
          }
        }
      }
      line(anchor, pt(x, y), color);
    }
    output.c.beginPath();
    output.c.roundRect(x - w / 2, y - 12, w, 24, 7);
    output.c.fillStyle = '#061521f5';
    output.c.fill();
    output.c.strokeStyle = color + 'ad';
    output.c.lineWidth = 1;
    output.c.stroke();
    output.c.fillStyle = color;
    output.c.fillText(text, x, y + 4);
    return { x, y, half: w / 2 };
  }
  function shield(p: Point) {
    output.c.save();
    output.c.translate(p.x, p.y);
    output.c.beginPath();
    output.c.moveTo(0, -6);
    output.c.lineTo(5, -4);
    output.c.quadraticCurveTo(6, 3, 0, 6);
    output.c.quadraticCurveTo(-6, 3, -5, -4);
    output.c.closePath();
    output.c.fillStyle = '#0a343c';
    output.c.fill();
    output.c.lineWidth = 1.5;
    output.c.strokeStyle = mint;
    output.c.stroke();
    output.c.restore();
  }

  return { line, dot, glow, label, ring, shield };
}
