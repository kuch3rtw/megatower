import { expect, it } from 'vitest';
import { RoomCamera } from '../../../src/pages/shift/camera';
import { fixed, liftDrop, relay, relayDepth, relaySwitch } from '../../../src/pages/shift/game';
import { project, centerU, centerV } from '../../../src/pages/shift/projection';

const portrait = { x: 0, y: 138, width: 390, height: 462 };
const landscape = { x: 44, y: 5, width: 455, height: 364 };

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
