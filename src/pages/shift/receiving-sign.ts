import { portal, pt, type Point } from '../../entities/shift';
import { opening } from './occlusion';
import { readerSlope } from './vaultTap';

export function receivingSign(screen: (p: Point, z: number) => Point, scale: number) {
  // Same origin and projected edges as the moving leaf. The mount follows
  // the door even when the camera pans past the edge of the viewport.
  const center = screen(portal, 1.2);
  const dx = opening.left + opening.width / 2;
  const x = center.x + dx * scale;
  const emitter = pt(x, center.y + (opening.top + dx * readerSlope) * scale);
  const size = Math.max(.32, scale * 1.45);
  const half = 84 * size;
  const y = emitter.y - 35 * size;
  return { x, y, size, half, extent: half * readerSlope + 20 * size, emitter, jamb: opening.width * scale / 2 };
}

export function onSign(p: Point, sign: ReturnType<typeof receivingSign>) {
  const dx = p.x - sign.x;
  return Math.abs(dx) <= sign.half + 2 && Math.abs(p.y - sign.y - dx * readerSlope) <= 20 * sign.size + 3;
}
