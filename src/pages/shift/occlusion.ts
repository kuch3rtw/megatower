import type { Game, Point } from '../../entities/shift';
import { project, roomWidth, type DepthPass } from './projection';
import origin from '../../../art/shift/behind.json';

const clamp = (x: number) => Math.min(1, Math.max(0, x));

// The fixed warehouse floor must not clip a rider below it. The moving
// deck and front railing are composited separately around the character.
export function riderOnLift(g: Game) {
  return g.zone.warehouse && g.lift.arrival < 1 && g.targets.near('lift');
}

export function revealRen(g: Game) {
  return g.started && !g.player.hidden && !g.lift.moving && !g.lift.departing && !g.ventilation.changingFloor;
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

// Only fade the door when its plane is in front of Ren and covers his silhouette.
export function doorOpacity(ren: Point, sill: Point, quiet = false) {
  if (ren.y >= sill.y) return 1;
  const overlap = 1 - propOpacity(ren, sill, 280, 82, quiet);
  return 1 - 0.62 * overlap;
}

// The warehouse render has a solid desk and wall here. Clear exactly the
// area replaced by the passage art, keeping the foreground boxes and jambs.
export const opening = { left: -54, top: -130, width: 97, height: 272 };
export function openPassage(room: DepthPass, sill: Point): DepthPass {
  const { u, v } = project({ ...sill, z: 1.2 });
  const pixels = room.pixels.slice();
  const x = u - room.u, y = v - room.v;
  const first = Math.max(0, Math.ceil(x + opening.left));
  const end = Math.min(room.width, Math.ceil(x + opening.left + opening.width));
  for (let i = first; i < end; i++) {
    const top = Math.ceil(y + (i - x) / 2 + opening.top);
    for (let j = Math.max(0, top); j < Math.min(room.height, top + opening.height); j++)
      pixels[j * room.width + i] = 255;
  }
  return { ...room, pixels };
}

// Sample the upper body, not the feet. A low pedestal must still hide the
// legs, even when it occupies a large part of the patch around Ren.
export function roomReveal(g: Game, depth: Uint8ClampedArray) {
  if (!revealRen(g) || g.ventilation.inside) return 0;
  const anchor = project({ ...g.player.pos, z: 0 });
  return upperBodyCover(anchor,g.player.quiet,depth,roomWidth);
}

export function upperBodyCover(anchor: ReturnType<typeof project>, quiet: boolean,
  depth: Uint8ClampedArray, width: number) {
  let cover = 0;
  for (let j = 0; j < 5; j++) {
    const rise = (quiet ? 90 : 116) + j * (quiet ? 15 : 21);
    const plane = anchor.depth - rise / 235.15;
    const center = Math.round(anchor.v - rise) * width + Math.round(anchor.u);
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
    const anchor = project({ ...g.player.pos, z: 0 });
    const left = Math.round(anchor.u) - 144,
      top = Math.round(anchor.v) - 300;
    const key = [left, top, g.player.quiet, image.src].join('/');
    if (key !== last) {
      last = key;
      visible = false;
      const mid = g.player.quiet ? 76 : 114;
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

// Order by the feet in floor coordinates, independent of sprite height or role.
export function depthQueue() {
  const objects: { depth: number; render: () => void }[] = [];
  return {
    add(p: Point, render: () => void) {
      objects.push({ depth: p.x + p.y, render });
    },
    paint() {
      objects.sort((a, b) => a.depth - b.depth).forEach(o => o.render());
    },
  };
}
