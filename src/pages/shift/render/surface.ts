import { walkColor } from '../../../shared/ren/walk';
import { receivingOrigin, pt, type Point } from '../../../entities/shift';
import { shaftFrame } from '../framing';
import { bridge } from '../transit';
import { paintSkyline } from '../../../shared/lib/skyline';
import { RoomCamera } from '../camera';
import { project, roomWidth, roomHeight, centerU } from '../projection';

export type SurfaceLayer = ReturnType<typeof createSurfaceLayer>;

export function createSurfaceLayer(canvas: HTMLCanvasElement) {
  const output = { c: canvas.getContext('2d')!, standby: false, backgroundKey: '' };
  const mint = walkColor,
    amber = '#ffca76',
    red = '#ff765d';
  const full = (p: Point, z = 0) => ({ ...p, z });
  const world = (p: Point, z = 0) => project(full(p, z));
  const receivingOffset = {
    x: world(receivingOrigin).u - world(pt(0, 0)).u,
    y: world(receivingOrigin).v - world(pt(0, 0)).v,
  };
  const height = {
    rail: 1.07,
    tunnel: 0.72,
    case: 1.55,
    locker: 2.33,
    radio: 1.44,
    cart: 1.68,
    light: 1.85,
    computer: 1.46,
    door: 1.78,
    barrel: 1.12,
    service: 0.07,
    lift: 0.1,
  };
  const camera = new RoomCamera(shaftFrame);
  const city = document.createElement('canvas');
  const backdrop = document.createElement('canvas');
  let displaySize = '';
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    const frame = document.getElementById('stage')!.getBoundingClientRect();
    if (!w || !h || !frame.width || !frame.height) return;
    // Labels and buttons stay inside the stage. Scenery can extend into the
    // transient feedback row on phones and between desktop toolbar controls.
    const header = document.querySelector('header')!.getBoundingClientRect();
    const feedback = document.querySelector('footer .feedback')!.getBoundingClientRect();
    const stacked = feedback.top >= frame.bottom - 1;
    const toolbarAbove = header.bottom <= frame.y && !stacked;
    const space = { top: frame.y, bottom: frame.bottom };
    if (stacked) {
      space.top = Math.max(header.bottom, frame.y - 24);
      space.bottom = feedback.bottom;
    } else if (toolbarAbove) {
      // Only borrow the top strip if the middle half of the stage is free.
      const brand = document.querySelector('.brand')!.getBoundingClientRect();
      const tools = document.querySelector('.tools')!.getBoundingClientRect();
      if (brand.right <= frame.left + frame.width / 4 && tools.left >= frame.right - frame.width / 4)
        space.top = 0;
      space.bottom = h;
    }
    camera.fit(w, h, frame, space);
    const context = document.getElementById('context')?.getBoundingClientRect();
    camera.arcBottom = stacked && context ? context.bottom : frame.bottom;
    const dpi = Math.min(devicePixelRatio, 2.5, Math.sqrt(1800000 / Math.max(1, w * h)));
    const sizeKey = [w, h, dpi].join(',');
    if (displaySize === sizeKey) return;
    displaySize = sizeKey;
    output.backgroundKey = '';
    canvas.width = w * dpi;
    canvas.height = h * dpi;
    output.c.setTransform(dpi, 0, 0, dpi, 0, 0);
    backdrop.width = canvas.width;
    backdrop.height = canvas.height;
    backdrop.getContext('2d')!.setTransform(dpi, 0, 0, dpi, 0, 0);
    paintSkyline(city, w, h, dpi);
    bridge(city.getContext('2d')!, w, h);
  }
  function screen(p: Point, z = 0) {
    const { w, h, s, x, y } = camera,
      { u, v } = world(p, z);
    return pt(w / 2 + x + (u - centerU) * s, h / 2 + y + (v - camera.pivotV) * s);
  }
  function floor(p: Point, z = 0) {
    const { w, h, s, x, y } = camera;
    const u = ((p.x - w / 2 - x) / s + centerU - roomWidth / 2) / 96,
      v = ((p.y - h / 2 - y) / s + camera.pivotV - roomHeight / 2 - (1.45 - z) * 96 * Math.sqrt(1.5)) / 48;
    // Exact half cells (rail, gate and lift) can land a few ulps either side after zoom.
    return pt(Math.round(3.5 + (u + v) / 2 + 1e-9), Math.round(3 + (v - u) / 2 + 1e-9));
  }

  function ease(value: number) {
    const t = Math.max(0, Math.min(1, value));
    return t * t * (3 - 2 * t);
  }
  const between = (a: Point, b: Point, t: number) => pt(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);

  return {
    camera, floor, screen, resize, world, output, height, amber, red, mint, ease, between,
    receivingOffset, full, backdrop, city,
  };
}
