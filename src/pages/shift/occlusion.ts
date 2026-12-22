import type { Game, Point } from './game';
import { project, roomWidth } from './projection';
import origin from '../../../art/shift/behind.json';

const clamp = (x: number) => Math.min(1, Math.max(0, x));

export function revealRen(g: Game) {
  return g.started && !g.hidden && !g.movingLift && !g.departing && !g.changingFloor;
}

// Projected overlap in the unscaled render. A prop behind Ren is always opaque.
export function propOpacity(ren: Point, prop: Point, height: number, width: number, quiet = false) {
  const x = prop.x - ren.x,
    y = prop.y - ren.y;
  const depth = x + y;
  if (depth <= 0) return 1;
  const across = width - Math.abs(x - y) * 96;
  const aboveWaist = height - depth * 48 - (quiet ? 90 : 116);
  return 1 - 0.65 * clamp((across + 8) / 36) * clamp(aboveWaist / 40);
}

// Sample the upper body, not the feet. A low pedestal must still hide the
// legs, even when it occupies a large part of the patch around Ren.
export function roomReveal(g: Game, depth: Uint8ClampedArray) {
  if (!revealRen(g) || g.inRelay) return 0;
  const anchor = project({ ...g.pos, z: 0 });
  let cover = 0;
  for (let j = 0; j < 5; j++) {
    const rise = (g.quiet ? 90 : 116) + j * (g.quiet ? 15 : 21);
    const plane = anchor.depth - rise / 235.15;
    const center = Math.round(anchor.v - rise) * roomWidth + Math.round(anchor.u);
    for (let dx = -36; dx <= 36; dx += 12) {
      const gap = plane - (32 + depth[center + dx] / 16);
      cover += clamp((gap - 0.12) * 3);
    }
  }
  return clamp((cover / 35 - 0.2) / 0.45);
}

// A local, feathered cutaway. Sample the static depth pass once per 4x4
// texels around Ren, never the main canvas. Reuse the patch while stopped.
export function makeCutaway(depth: Uint8ClampedArray) {
  const patch = document.createElement('canvas'),
    mask = document.createElement('canvas');
  const step = 4;
  patch.width = 288;
  patch.height = 384;
  mask.width = patch.width / step;
  mask.height = patch.height / step;
  const layer = patch.getContext('2d')!,
    stencil = mask.getContext('2d')!;
  const pixels = stencil.createImageData(mask.width, mask.height);
  let last = '',
    visible = false;
  return (ctx: CanvasRenderingContext2D, g: Game, foot: Point, scale: number, image: HTMLImageElement) => {
    const strength = roomReveal(g, depth);
    if (!strength) return 0;
    const anchor = project({ ...g.pos, z: 0 });
    const left = Math.round(anchor.u) - 144,
      top = Math.round(anchor.v) - 300;
    const key = [left, top, g.quiet, image.src].join('/');
    if (key !== last) {
      last = key;
      visible = false;
      const mid = g.quiet ? 76 : 114;
      for (let j = 0, k = 3; j < mask.height; j++) {
        const dv = j * step + 2 - 300;
        const plane = anchor.depth + dv / 235.15;
        const row = (top + j * step + 2) * roomWidth + left;
        const dy = (dv + mid) / (mid + 79);
        for (let i = 0; i < mask.width; i++, k += 4) {
          const dx = i * step + 2;
          const gap = plane - (32 + depth[row + dx] / 16);
          const feather = 1 - ((dx - 144) / 144) ** 2 - dy * dy;
          const alpha = clamp((gap - 0.08) * 3) * clamp(feather * 2.2);
          pixels.data[k] = 170 * alpha * strength;
          if (alpha > 0) visible = true;
        }
      }
      if (visible) {
        stencil.putImageData(pixels, 0, 0);
        layer.clearRect(0, 0, patch.width, patch.height);
        layer.drawImage(image, origin.u - left, origin.v - top);
        layer.globalCompositeOperation = 'destination-in';
        layer.drawImage(mask, 0, 0, patch.width, patch.height);
        layer.globalCompositeOperation = 'source-over';
      }
    }
    if (visible)
      ctx.drawImage(
        patch,
        foot.x + (left - anchor.u) * scale,
        foot.y + (top - anchor.v) * scale,
        patch.width * scale,
        patch.height * scale,
      );
    return strength;
  };
}
