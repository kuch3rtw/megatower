import { labelWidth, paintLabel } from '../../../shared/ren/label';
import { floorRing } from '../../../shared/ren/walk';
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
    floorRing(output.c,p,r,color,w);
  }
  function label(p: Point, text: string, color: string, anchor?: Point) {
    const w = labelWidth(output.c,text);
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
    paintLabel(output.c,x,y,w,text,color);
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
