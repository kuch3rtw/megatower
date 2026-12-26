import {
  architecture, machines, pt, receivingDoor, spareCard, Guard, PatrolRoute, RoomLayout, bay, hall,
} from '../../../src/entities/shift';
import { expect, it } from 'vitest';
const { rooms } = architecture;
import { RoomCamera } from '../../../src/pages/shift/camera';
import { project } from '../../../src/pages/shift/projection';

it('removes interior seams and clips vision at the first exposed edge of a recessed floor', () => {
  const room = new RoomLayout({
    floor: [[0, 3, 0, 0], [0, 0, 0, 3]], coverShape: 'square', stock: [], high: [], low: [],
  });
  expect(room.tiles).toHaveLength(7);
  expect(room.boundary(pt(0, 0), 0, 1)).toBe(3.5);
  expect(room.boundary(pt(0, 3), Math.SQRT1_2, -Math.SQRT1_2)).toBeCloseTo(Math.SQRT1_2);
  expect(room.route(pt(0, 3), pt(3, 0))).toHaveLength(6);
  expect(room.route(pt(0, 3), pt(3, 0), (_, to) => to.y === 1)).toBeUndefined();
});

it.each(['hall', 'bay'] as const)('uses the same stock and rail for movement and cover in %s', id => {
  const room = id === 'hall' ? hall : bay;
  for (const stack of rooms[id].stock) {
    const cell = pt(stack.x, stack.y);
    expect(room.contains(cell)).toBe(true);
    expect(room.open(cell)).toBe(false);
    expect(room.high.some(p => p.x === cell.x && p.y === cell.y)).toBe((stack.count ?? 1) > 1);
  }
  const [a, b] = room.rail!.landings;
  expect(room.open(a) && room.open(b)).toBe(true);
  expect(room.canStep(a, b)).toBe(false);
  expect(room.canStep(b, a)).toBe(false);
});

it('keeps every open bay tile and every panel reachable from the doorway', () => {
  for (const p of [...bay.tiles.filter(t => bay.open(t)), spareCard, ...Object.values(machines).map(m => m.at)]) {
    expect(bay.route(receivingDoor.room, p), JSON.stringify(p)).toBeDefined();
  }
  const { at, panel, height } = machines.purge;
  const button = project({ ...panel, z: height });
  const ren = project({ ...at, z: height });
  expect(button.u - ren.u).toBeGreaterThan(70);
});

it('routes around a newly placed crate and keeps independent clocks on the same assignment', () => {
  const start = pt(0, 0);
  const route = new PatrolRoute([
    { p: pt(2, 0), face: 1, wait: 2, name: 'desk', activity: 'tablet' },
    { p: start, face: 0, wait: 1 },
  ], 1);
  const guard = new Guard(start, 0, 0, route);
  const layout = new RoomLayout({
    floor: [[0, 2, 0, 1]], coverShape: 'square', high: [], low: [], stock: [{ x: 1, y: 0 }],
  });
  const path = layout.route.bind(layout);
  for (const expected of [pt(0, 1), pt(1, 1), pt(2, 1), pt(2, 0)]) {
    expect(guard.patrolSegment(1, path)).toBe(false);
    expect(guard.pos).toEqual(expected);
  }
  expect(guard.heading).toBe(1);
  const forecast = guard.copy();
  expect(forecast.patrolSegment(2, path)).toBe(true);
  forecast.nextStop();
  expect(forecast.stop.p).toEqual(start);
  expect(guard.stop.activity).toBe('tablet');
  expect(guard.wait).toBe(2);
  expect(guard.step).toBe(route.index('desk'));
});

it('interpolates room frames through a door without resetting manual zoom', () => {
  const a = { top: 200, bottom: 2000, left: 0, right: 1600 };
  const b = { top: 500, bottom: 1700, left: 100, right: 1500 };
  const camera = new RoomCamera(a);
  camera.fit(390, 844, { x: 0, y: 138, width: 390, height: 530 });
  camera.scale(1.5);
  const start = { x: camera.x, y: camera.y, scale: camera.s };
  camera.focus(b);
  const end = { x: camera.x, y: camera.y, scale: camera.s };
  camera.focus(a, b, .5);
  expect(camera.s).toBeCloseTo((start.scale + end.scale) / 2);
  expect(camera.x).toBeCloseTo((start.x + end.x) / 2);
  expect(camera.y).toBeCloseTo((start.y + end.y) / 2);
  expect(camera.zoom).toBe(1.5);
});

it('connects both dock aisles with room to walk behind cover', () => {
  const lift = pt(7, 7);
  for (const p of hall.tiles) {
    expect(Math.abs(p.x - p.y)).toBeLessThanOrEqual(7);
    if (hall.open(p)) expect(hall.route(lift, p), JSON.stringify(p)).toBeDefined();
  }
  expect(hall.route(pt(6, 8), pt(3, 8))).toHaveLength(5);
  expect(hall.route(pt(8, 6), pt(8, 5))).toHaveLength(1);
  expect(hall.contains(pt(8, 3))).toBe(true);
  for (const n of [6, 7, 8]) {
    expect(hall.contains(pt(n, 9))).toBe(false);
    expect(hall.contains(pt(9, n))).toBe(false);
  }
});
