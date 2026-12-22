import { expect, it } from 'vitest';
import { RoomCamera } from '../../../src/pages/shift/camera';
import { Game, fixed, liftDrop, relay, relayDepth, relaySwitch } from '../../../src/pages/shift/game';
import { propOpacity, revealRen, roomReveal } from '../../../src/pages/shift/occlusion';
import {
  project,
  centerU,
  centerV,
  hitsRack,
  hitsCart,
  hitsComputer,
  roomWidth,
  roomHeight,
} from '../../../src/pages/shift/projection';

const portrait = { x: 0, y: 138, width: 390, height: 462 };
const landscape = { x: 44, y: 5, width: 455, height: 364 };

it.each([0.18, 0.238, 0.58])(
  'distinguishes both monitors and keyboards from the aisle at scale %f',
  (scale) => {
    const origin = project({ ...fixed.computer, z: 0 });
    const base = { x: 251.6, y: 379.2 };
    function tap(x: number, y: number, z: number) {
      const point = project({ x, y, z });
      return hitsComputer(
        {
          x: Math.round(base.x + (point.u - origin.u) * scale),
          y: Math.round(base.y + (point.v - origin.v) * scale),
        },
        base,
        scale,
      );
    }
    for (const x of [4.52, 5.39]) {
      expect(tap(x, 0.22, 1.46)).toBe(true);
      expect(tap(x, 0.39, 1.06)).toBe(true);
      expect(tap(x, 0.46, 0.52)).toBe(false);
    }
    for (let x = 4; x <= 7; x++) expect(tap(x, 1, 0)).toBe(false);
    expect(tap(7, 0.65, 1.42)).toBe(false);
    expect(tap(3.5, 1, 1.07)).toBe(false);
  },
);

it.each([portrait, landscape, { x: 26, y: 83, width: 889, height: 703 }])(
  'keeps the theft button near the actors and out of the HUD in a $width px play area',
  (frame) => {
    const camera = new RoomCamera();
    camera.fit(1280, 844, frame);
    const { x, y, width, height } = frame;
    const ren = { x: x + width / 2, y: y + height * 0.6 };
    const guard = { x: ren.x + 35, y: ren.y - 20 };
    const above = camera.theftPrompt(guard, ren, false)!;
    expect(Math.abs(above.left + 26 - guard.x)).toBeLessThanOrEqual(0.5);
    expect(above.top + 52).toBeLessThan(guard.y - 260 * camera.s);
    camera.scale(2.45);
    for (const point of [
      { x: x + 1, y: y + 23 },
      { x: x + width - 2, y: y + 15 },
    ]) {
      const side = camera.theftPrompt(point, ren, false)!;
      expect(side.side).toBe(true);
      expect(side.left).toBeGreaterThanOrEqual(x);
      expect(side.left + 52).toBeLessThanOrEqual(x + width);
      expect(side.top).toBeGreaterThanOrEqual(y);
      expect(side.top + 52).toBeLessThanOrEqual(y + height);
    }
    const outside = { x: x + width + 15, y: ren.y };
    expect(camera.theftPrompt(outside, ren, false)).toEqual(camera.theftPrompt(ren, ren, false));
    expect(camera.theftPrompt(outside, outside, false)).toBeUndefined();
  },
);

it('fades only foreground objects overlapping Ren in the camera projection', () => {
  const ren = { x: 5, y: 2 };
  const front = { x: 6, y: 3 };
  expect(propOpacity(ren, front, 270, 94)).toBeCloseTo(0.35);
  expect(propOpacity(ren, front, 185, 80, true)).toBe(1);
  expect(propOpacity({ x: 0, y: -2 }, fixed.case, 185, 80, true)).toBe(1);
  expect(propOpacity(front, ren, 200, 94)).toBe(1);
  expect(propOpacity(ren, { x: 7, y: 2 }, 200, 94)).toBe(1);
  expect(propOpacity(ren, { x: 7, y: 4 }, 130, 94)).toBe(1);
});

it('keeps low cover opaque until it obscures the upper body', () => {
  const g = new Game();
  g.started = true;
  const { v } = project({ ...g.pos, z: 0 });
  const depth = new Uint8ClampedArray(roomWidth * roomHeight).fill(255);
  const cover = (height: number) => depth.fill(0, Math.round(v - height) * roomWidth);
  cover(85);
  expect(roomReveal(g, depth)).toBe(0);
  g.quiet = true;
  expect(roomReveal(g, depth)).toBe(0);
  cover(110);
  expect(roomReveal(g, depth)).toBeGreaterThan(0);
  g.quiet = false;
  expect(roomReveal(g, depth)).toBe(0);
  cover(250);
  expect(roomReveal(g, depth)).toBe(1);
});

it('keeps the room intact before play, inside a locker and during extraction', () => {
  const g = new Game();
  expect(revealRen(g)).toBe(false);
  g.started = true;
  expect(revealRen(g)).toBe(true);
  g.hidden = true;
  expect(revealRen(g)).toBe(false);
  g.hidden = false;
  g.departing = true;
  expect(revealRen(g)).toBe(false);
});

it.each([0.187, 0.238, 0.52])('reserves the floor behind the cart for walking at scale %f', (s) => {
  const pixel = (x: number, y: number) => {
    const { u, v } = project({ x, y, z: 0 });
    return { x: 67 + (u - centerU) * s, y: 228 + (v - centerV) * s };
  };
  for (const x of [2, 3, 4, 5]) {
    const base = pixel(x, 5);
    expect(hitsCart(base, base, s)).toBe(true);
    for (const p of [pixel(x - 1, 4), pixel(x - 2, 3)]) {
      for (const dx of [-5, 0, 5]) {
        expect(hitsCart({ ...p, x: p.x + dx }, base, s)).toBe(false);
      }
      expect(hitsCart(p, base, s, true)).toBe(true);
    }
    for (const p of [pixel(x - 1, 5), pixel(x, 4), pixel(x - 1, 3), pixel(x - 2, 4)]) {
      expect(hitsCart(p, base, s)).toBe(false);
    }
  }
});

it.each([
  [390, 844, portrait],
  [844, 390, landscape],
  [320, 568, { x: 0, y: 105, width: 320, height: 257 }],
  [1366, 800, { x: 28, y: 83, width: 970, height: 698 }],
] as const)('frames the room between the controls on a %i by %i canvas', (w, h, r) => {
  const camera = new RoomCamera();
  camera.fit(w, h, r);
  camera.pan(-500, 800);
  const x = w / 2 + camera.x,
    y = h / 2 + camera.y;
  expect(x).toBeCloseTo(r.x + r.width / 2);
  expect(y).toBeCloseTo(r.y + r.height / 2);
  expect(camera.s * 1640).toBeLessThanOrEqual(r.width + 1e-6);
  for (const height of [-liftDrop, -1.5, 0]) {
    camera.followLift(height);
    const top = project({ ...fixed.case, z: 2.4 }).v;
    const bottom = project({ x: 8.5, y: 8.5, z: height - 0.5 }).v;
    expect((centerV - top) * camera.s).toBeLessThan(r.height / 2);
    expect((bottom - centerV) * camera.s).toBeLessThan(r.height / 2);
  }

  camera.scale(3);
  expect(camera.zoom).toBe(2.45);
  for (const point of Object.values(fixed)) {
    for (const z of [0, 2.4]) {
      const { u, v } = project({ ...point, z });
      const dx = (u - centerU) * camera.s,
        dy = (v - centerV) * camera.s;
      camera.pan(x - (w / 2 + camera.x + dx), y - (h / 2 + camera.y + dy));
      expect(Math.abs(w / 2 + camera.x + dx - x)).toBeLessThan(r.width / 2 - 20);
      expect(Math.abs(h / 2 + camera.y + dy - y)).toBeLessThan(r.height / 2 - 20);
    }
  }
  camera.scale(1);
  expect(w / 2 + camera.x).toBeCloseTo(x);
  expect(h / 2 + camera.y).toBeCloseTo(y);
});

it('keeps the pinched point between both fingers and recentres on rotation at overview', () => {
  const camera = new RoomCamera();
  camera.fit(390, 844, portrait);
  const u = (160 - 195 - camera.x) / camera.s,
    v = (380 - 422 - camera.y) / camera.s;
  camera.scale(2, { x: 160, y: 380 }, { x: 185, y: 395 });
  expect(195 + camera.x + u * camera.s).toBeCloseTo(185);
  expect(422 + camera.y + v * camera.s).toBeCloseTo(395);
  camera.fit(844, 390, landscape);
  expect(camera.zoom).toBe(2);
  camera.scale(0.75);
  expect(camera.zoom).toBe(1);
  expect(422 + camera.x).toBeCloseTo(landscape.x + landscape.width / 2);
  expect(195 + camera.y).toBeCloseTo(landscape.y + landscape.height / 2);
});

it('never steps backwards on takeoff or forwards during descent on a short phone', () => {
  const camera = new RoomCamera();
  camera.fit(320, 568, { x: 0, y: 110, width: 320, height: 296 });
  for (const direction of [1, -1]) {
    let previous = camera.s;
    for (let i = 0; i <= 100; i++) {
      camera.followLift(-liftDrop * (direction === 1 ? 1 - i / 100 : i / 100));
      expect((camera.s - previous) * direction).toBeGreaterThanOrEqual(-1e-8);
      previous = camera.s;
    }
  }
});

it.each([portrait, { ...portrait, height: 530 }, landscape, { x: 0, y: 110, width: 320, height: 256 }])(
  'fits the lower sill and both relay interactions between panels',
  (frame) => {
    const camera = new RoomCamera();
    camera.fit(frame.width, frame.height, frame);
    const sill = project({ x: 8.61, y: 8.61, z: -4 });
    expect(sill.v).toBeLessThan(2440);
    expect((sill.v - camera.pivotV) * camera.s).toBeLessThan(frame.height / 2);
    camera.followLift(0);
    const before = camera.s;
    camera.followLift(0, 1);
    expect(camera.pivotV).toBe(centerV);
    if (frame.height >= 2080 * before) expect(camera.s).toBe(before);
    expect(camera.zoom).toBe(1);
    for (const p of [
      relaySwitch,
      { ...relay.exit, z: 0.12 - relayDepth },
      { ...relay.exit, z: 3.62 - relayDepth },
      { ...fixed.door, z: 1.5 },
    ]) {
      const { u, v } = project(p);
      expect(Math.abs(v - camera.pivotV) * camera.s + 23).toBeLessThan(frame.height / 2);
      expect(Math.abs(u - centerU) * camera.s + 23).toBeLessThan(frame.width / 2);
    }
    camera.followLift(0);
    expect(camera.pivotV).toBe(centerV);
  },
);

it.each([
  [390, 844, 138, 462],
  [320, 568, 110, 296],
])(
  'keeps the visible rack and floor distinct on a %i by %i phone after camera gestures',
  (w, h, top, height) => {
    const camera = new RoomCamera();
    camera.fit(w, h, { x: 0, y: top, width: w, height });
    camera.followLift(0);
    const pixel = (x: number, y: number, z = 0) => {
      const p = project({ x, y, z });
      return {
        x: w / 2 + camera.x + (p.u - centerU) * camera.s,
        y: h / 2 + camera.y + (p.v - centerV) * camera.s,
      };
    };
    for (const zoom of [1, 1.55, 2.45]) {
      camera.scale(zoom);
      camera.pan(-97, 34);
      const base = pixel(fixed.tunnel.x, fixed.tunnel.y);
      // Points on the two open faces, including the ribbon, sill and outer frame.
      for (const p of [
        pixel(6.71, 3.61, 0.9),
        pixel(7, 3.54, 0.55),
        pixel(7, 3.61, 0.08),
        pixel(7.47, 2.76, 0.7),
        pixel(7, 2.52, 0.46),
      ]) {
        expect(hitsRack(p, base, camera.s)).toBe(true);
      }
      for (const floor of [pixel(7, 4), pixel(7, 2), pixel(6, 4), pixel(7.08, 3.9), pixel(7.2, 2.08)]) {
        expect(hitsRack(floor, base, camera.s)).toBe(false);
      }
    }
  },
);
