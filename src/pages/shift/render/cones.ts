import { type Guard, Game, pt, obstacles, type Point } from '../../../entities/shift';
import { visibilityDistance } from '../cone';
import { roomWidth, roomHeight, centerU } from '../projection';
import type { SurfaceLayer } from './surface';

export type ConesLayer = ReturnType<typeof createConesLayer>;

export function createConesLayer(surfaceLayer: SurfaceLayer) {
  const { world, camera, output } = surfaceLayer;

  // Keep the sight cone on the floor, off the tops of the crates and the gate.
  const floorMask = document.createElement('canvas'), bayFloorMask = document.createElement('canvas');
  const cones = new WeakMap<Guard, { canvas: HTMLCanvasElement; key: string }>();
  function prepareFloor(target: HTMLCanvasElement, mask: Uint8ClampedArray, lift: boolean) {
    const w = target.width = roomWidth / 2, h = target.height = roomHeight / 2;
    const ctx = target.getContext('2d')!,
      pixels = ctx.createImageData(w, h);
    const center = world(pt(0, 0));
    for (let i = 0; i < w * h; i++) {
      const v = Math.floor(i / w) * 2,
        u = (i % w) * 2;
      const dz = center.depth - (32 + mask[v * roomWidth + u] / 16);
      const height = dz * 0.5 - (Math.sqrt(3 / 8) * (v - center.v)) / 96;
      if (Math.abs(height) < 0.145) pixels.data[4 * i + 3] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
    if (!lift) return;
    // The mobile deck is absent from the static depth pass.
    ctx.beginPath();
    for (const p of [pt(5.5, 5.5), pt(5.5, 8.5), pt(8.5, 8.5), pt(8.5, 5.5)]) {
      const { u, v } = world(p);
      ctx.lineTo(u / 2, v / 2);
    }
    ctx.fill();
  }
  function drawSectors(g: Game, bay: boolean) {
    if (g.lift.departing) return;
    for (const npc of g.guards) {
      if (npc.inside !== bay || !npc.drawsSector(g)) continue;
      sightCone(g, npc);
    }
  }

  function sightCone(g: Game, npc: Guard) {
    const { w, h, x, y, s } = camera;
    const left = w / 2 + x - centerU * s, top = h / 2 + y - camera.pivotV * s;
    const range = npc.rangeFor(g), spread = npc.spreadFor(g);
    const high = npc.aiming(g) || !!(npc.pursuit && !npc.pursuit.lost);
    const key = [
      npc.inside, npc.pos.x, npc.pos.y, npc.heading, range, spread, high,
      g.player.quiet, !!g.bay.steamLeft, g.vault.open, g.props.cart.x, g.props.cart.y, g.props.barrel.x, g.props.barrel.y,
    ].join(',');
    let cache = cones.get(npc);
    if (!cache) {
      const canvas = document.createElement('canvas');
      canvas.width = roomWidth / 2;
      canvas.height = roomHeight / 2;
      cones.set(npc, cache = { canvas, key: '' });
    }
    const cone = cache.canvas;
    if (cache.key === key) {
      output.c.drawImage(cone, left, top, roomWidth * s, roomHeight * s);
      return;
    }
    cache.key = key;
    const layer = cone.getContext('2d')!;
    layer.clearRect(0, 0, cone.width, cone.height);
    layer.save();
    // Cache visibility in the room's projection, independent of camera motion.
    layer.scale(.5, .5);
    const a = world(npc.pos);
    layer.beginPath();
    layer.moveTo(a.u, a.v);
    const cover = npc.inside ? undefined : obstacles(g, true);
    for (let i = -38; i <= 38; i++) {
      const heading = npc.heading + spread * i / 38;
      const dx = Math.sin(heading), dy = Math.cos(heading);
      const d = visibilityDistance(g, dx, dy, cover, npc);
      const b = world(pt(npc.pos.x + dx*d, npc.pos.y + dy*d));
      layer.lineTo(b.u, b.v);
    }
    layer.closePath();
    finishSector(layer, pt(a.u, a.v), range, high, npc.inside ? bayFloorMask : floorMask);
    output.c.drawImage(cone, left, top, roomWidth * s, roomHeight * s);
  }

  function finishSector(layer: CanvasRenderingContext2D, a: Point, range: number, high: boolean, mask: HTMLCanvasElement) {
    const color = high ? '#ff3e37' : '#ff994a';
    const grad = layer.createRadialGradient(a.x, a.y, 2, a.x, a.y, 135 * range);
    grad.addColorStop(0, color + 'a0');
    grad.addColorStop(1, color + '23');
    layer.fillStyle = grad;
    layer.fill();
    layer.strokeStyle = color + 'bf';
    layer.lineWidth = 3;
    layer.stroke();
    layer.restore();
    layer.globalCompositeOperation = 'destination-in';
    layer.drawImage(mask, 0, 0);
    layer.globalCompositeOperation = 'source-over';
  }

  return { prepareFloor, floorMask, bayFloorMask, drawSectors };
}
