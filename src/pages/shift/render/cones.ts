import { Game, pt } from '../../../entities/shift';
import { visibleCells } from '../sight';
import { roomWidth, roomHeight, centerU } from '../projection';
import type { SurfaceLayer } from './surface';

export type ConesLayer = ReturnType<typeof createConesLayer>;

export function createConesLayer(surfaceLayer: SurfaceLayer) {
  const { world, camera, output } = surfaceLayer;

  // Keep the cell overlay on the floor, off the tops of the crates and the gate.
  const floorMask = document.createElement('canvas'), bayFloorMask = document.createElement('canvas');
  const overlays = new Map<boolean, { canvas: HTMLCanvasElement; key: string }>();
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
    const cells = visibleCells(g, bay);
    if (!cells.length) return;
    // Cache the union of visible tiles. Turning in place only requires a redraw
    // when a tile changes, and overlapping guards never double the opacity.
    const key = cells.map(({ index, high }) => high ? -index - 1 : index).join(',');
    let cache = overlays.get(bay);
    if (!cache) {
      const canvas = document.createElement('canvas');
      canvas.width = roomWidth / 2;
      canvas.height = roomHeight / 2;
      overlays.set(bay, cache = { canvas, key: '' });
    }
    const { canvas } = cache;
    if (key !== cache.key) {
      cache.key = key;
      const layer = canvas.getContext('2d')!;
      layer.clearRect(0, 0, canvas.width, canvas.height);
      layer.save();
      layer.scale(.5, .5);
      layer.lineJoin = 'round';
      for (const { p, high } of cells) {
        const { u, v } = world(p);
        layer.beginPath();
        layer.moveTo(u, v - 43);
        layer.lineTo(u + 86, v);
        layer.lineTo(u, v + 43);
        layer.lineTo(u - 86, v);
        layer.closePath();
        layer.fillStyle = high ? '#ff302f99' : '#ff862374';
        layer.fill();
        layer.strokeStyle = high ? '#ff665b' : '#ffad56e6';
        layer.lineWidth = 6;
        layer.stroke();
      }
      layer.restore();
      layer.globalCompositeOperation = 'destination-in';
      layer.drawImage(bay ? bayFloorMask : floorMask, 0, 0);
      layer.globalCompositeOperation = 'source-over';
    }
    const { w, h, x, y, s } = camera;
    output.c.drawImage(canvas, w / 2 + x - centerU * s, h / 2 + y - camera.pivotV * s, roomWidth * s, roomHeight * s);
  }

  return { prepareFloor, floorMask, bayFloorMask, drawSectors };
}
