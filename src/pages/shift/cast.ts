import type { Guard } from './guard';
import ren from '../../../art/shift/ren.json';
import guard from '../../../art/shift/guard.json';
import { dist, fixed, type Game } from './game';
import { project, type DepthPass } from './projection';

type Strip = { views: number; frames: number[][] };
type Pose = [Strip, number];
type ImageBank = Record<string, HTMLImageElement>;

const loop = (strip: Strip, phase: number): Pose => [strip, phase - Math.floor(phase)];
const still = (strip: Strip): Pose => [strip, 0];

// Four views for steps on the grid, eight for free turns and aiming.
// Drive the walk by distance so changing pace doesn't change the stride.
export function choosePose(g: Game, watch: boolean): Pose {
  const e = g.effect;
  const age = e ? g.time - e.t : 10;
  if (watch) {
    if (g.pursuit) return g.pursuit.next ? loop(guard.walk, g.time * 2) : still(guard.idle);
    if (g.mode === 'aim') return still(g.parcel.kind === 'guard' ? guard.loadedaim : guard.aim);
    if (g.onRadio) return still(g.parcel.kind === 'guard' ? guard.loadedradio : guard.radio);
    if (!g.departing && g.next && !g.wait) {
      const dx = g.next.x - g.guard.x,
        dy = g.next.y - g.guard.y;
      const progress = 1 - Math.hypot(dx, dy);
      return loop(g.parcel.kind === 'guard' ? guard.haul : guard.walk, progress);
    }
    if (g.parcel.kind === 'guard') return still(guard.hold);
    if (g.wait && (g.busy || g.mode === 'repair' || g.mode === 'seal'))
      return loop(guard.inspect, g.time * 0.73);
    return still(guard.idle);
  }
  if (g.parcel.kind === 'flight') return [ren.toss, (g.time - g.parcel.start) / 0.7];
  if (g.transit && !g.beforeVault) {
    if (g.changingFloor) return loop(ren.push, g.descent * 6);
    if (g.transit.id === 'rail') return [ren.vault, g.crossingProgress];
    return loop(g.cargo ? ren.slide : ren.crawl, 2 * g.crossingProgress);
  }
  // One stride per cell, including horizontal runs and the return trip.
  if (g.inRelay) return g.route.length ? loop(ren.sneak, -dist(g.pos, g.route[0])) : still(ren.quiet);
  // While the loose case moves to the hand, the pose must have empty hands.
  if (e?.item === 'case' && age < (e.kind === 'magnet' ? 0.46 : e.kind === 'drop' ? 0.61 : 0.49))
    return [e.q === fixed.case ? ren.grab : ren.floor, age / 0.61];
  if (g.bolt && g.time - g.bolt.launched < 0.43)
    return [g.cargo ? ren.loadedbolt : ren.bolt, (g.time - g.bolt.launched) / 0.43];
  if (e && e.item !== 'case' && age < 0.61 && e.kind !== 'blink' && (!g.route.length || age < 0.27)) {
    const t = age / 0.61;
    if (e.item === 'cart' || e.item === 'barrel') return [g.cargo ? ren.loadedpush : ren.push, t];
    return [g.cargo ? ren.loadedpanel : ren.panel, t];
  }
  if (g.doorProgress < 1) {
    const distance = Math.hypot(g.pos.x - g.doorwayPosition.x, g.pos.y - g.doorwayPosition.y);
    return loop(g.cargo ? (g.quiet ? ren.low : ren.haul) : g.quiet ? ren.sneak : ren.walk,
      -distance / (g.quiet ? 0.92 : 1.28));
  }
  if (!g.route.length || g.beforeVault)
    return still(g.cargo ? (g.quiet ? ren.lowhold : ren.hold) : g.quiet ? ren.quiet : ren.idle);
  const step = g.route[0];
  const d = g.trail.length - Math.hypot(step.x - g.pos.x, step.y - g.pos.y);
  return loop(
    g.cargo ? (g.quiet ? ren.low : ren.haul) : g.quiet ? ren.sneak : ren.walk,
    d / (g.quiet ? 0.92 : 1.28),
  );
}

export function frameFor([strip, t]: Pose, direction: number) {
  const column =
    ((Math.round((direction * strip.views) / (2 * Math.PI)) % strip.views) + strip.views) % strip.views;
  const row = Math.min(
    strip.frames.length / strip.views - 1,
    Math.floor((t * strip.frames.length) / strip.views),
  );
  return strip.frames[Math.max(0, row) * strip.views + column];
}

// Composite in the original render coordinates before applying the camera zoom.
// Each scanline compares the upright sprite's depth with the Cycles depth pass.
export function makeCast(art: ImageBank, room: DepthPass, vent: DepthPass, receivingDepth?: DepthPass) {
  const sheet = document.createElement('canvas');
  sheet.width = 352;
  sheet.height = 384;
  const src = sheet.getContext('2d')!;
  const stencil = document.createElement('canvas');
  stencil.width = 352;
  stencil.height = 384;
  const mask = stencil.getContext('2d')!;
  const pixels = mask.createImageData(352, 384);
  return (
    ctx: CanvasRenderingContext2D,
    g: Game,
    npc: Guard | undefined,
    p: { x: number; y: number; z: number },
    dir: number,
    standby: boolean,
    _previewTime = 0,
    reveal = 0,
    obstruction = 1,
    below: boolean = !npc && g.inRelay,
  ) => {
    const anchor = project(p);
    const watch = !!npc;
    const pose = !npc || npc === g.patrolGuard ? choosePose(g, watch)
      : npc.pursuit ? npc.pursuit.next ? loop(guard.walk, g.time * 2) : still(guard.idle)
      : (npc === g.watch && g.watch.talking) || npc.scanning ||
        (npc.wait && (npc.stop.activity === 'inspect' || npc.stop.activity === 'tablet')) ? loop(guard.inspect, g.time)
      : npc.wait ? still(guard.idle) : loop(guard.walk, g.time);
    const [x, y, w, h, dx, dy, index] = frameFor(pose, dir);
    const u = anchor.u + dx,
      v = anchor.v + dy;
    const bay = (npc?.inside ?? (!below && (g.inReceiving || g.transit?.id === 'duct') && g.doorProgress === 1)) && receivingDepth;
    const pass = bay || (below ? vent : room);
    const start = Math.round(u - pass.u),
      top = Math.round(v - pass.v);
    const left = Math.max(0, -start),
      right = Math.min(w, pass.width - start);
    src.clearRect(0, 0, w, h);
    src.drawImage(art[(watch ? 'guard' : 'ren') + index], x, y, w, h, 0, 0, w, h);
    const data = pixels.data;
    let covered = false;
    for (let j = 0; j < h; j++) {
      const opacity = 255 - 204 * reveal * Math.min(1, Math.max(0.32, -(dy + j) / 117.58));
      const row = (top + j) * pass.width + start;
      const front = (anchor.depth + (dy + j) / 235.15 - (p.z < 0 ? 0.06 : 0.24) - 32) * 16;
      let a = j * 352 * 4 + 3;
      for (let i = 0; i < w; i++, a += 4) {
        const hidden = i >= left && i < right && pass.pixels[row + i] < front;
        if (hidden) covered = true;
        data[a] = hidden ? opacity * obstruction : 0;
      }
    }
    if (standby) {
      src.globalCompositeOperation = 'source-atop';
      src.fillStyle = '#061d4277';
      src.fillRect(0, 0, w, h);
    }
    if (covered) {
      mask.putImageData(pixels, 0, 0, 0, 0, w, h);
      src.globalCompositeOperation = 'destination-out';
      src.drawImage(stencil, 0, 0, w, h, 0, 0, w, h);
    }
    src.globalCompositeOperation = 'source-over';
    ctx.drawImage(sheet, 0, 0, w, h, u, v, w, h);
  };
}
