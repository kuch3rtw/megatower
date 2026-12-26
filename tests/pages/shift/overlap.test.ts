import { expect, it } from 'vitest';
import { architecture, fixed, Game, pt, sensorRadius, warehouse, type Point } from '../../../src/entities/shift';
import { inFrontOfLocker, lockerHinge, onLiftStack, project } from '../../../src/pages/shift/projection';
import { makeWorkshop } from '../../../src/pages/shift/workshop';

// Projection measured at the upper hinge before launch and after arrival.
it.each([
  [.15103, 116.14, 232.56, [pt(106, 221), pt(109, 228)]],
  [.25802, 120.07, 352.67, [pt(110, 347), pt(110, 356)]],
  [.17934, 107.92, 255.34, [pt(85, 248)]],
  [.25802, 120.07, 403.07, [pt(95, 387)]],
] as const)('separates the sign from the locker at scale %f and hinge (%f,%f)', (s, x, y, sign) => {
  const hinge = project({ x: .535, y: 3.56, z: 2.4 });
  const screen = (p: Point, z = 0) => {
    const { u, v } = project({ ...p, z });
    return pt(x + (u - hinge.u) * s, y + (v - hinge.v) * s);
  };
  const unused = () => { throw Error('picking should not draw'); };
  const { wallTarget, lockerPoint, hitsHologram } = makeWorkshop(unused, { s }, screen, unused, unused, unused, unused);
  for (const p of [...sign, screen(pt(.209, 6.68), 2.39)]) expect(wallTarget(p)).toBeNull();
  for (const p of [lockerPoint(.23, 1.16, 0, .063), lockerPoint(.58, .55), lockerPoint(.44, 1.88)]) {
    expect(wallTarget(p)).toBe('locker');
  }
  const radio = screen(pt(.43, 6), 1.86);
  expect(wallTarget(radio)).toBeUndefined();
  expect(hitsHologram('radio', radio)).toBe(true);
});

it.each([[4, 8, 2.3, true], [4.48, 8, 1, true], [4, 8.48, .2, true],
  [4, 8, 0, false], [3, 5, 1, false], [4, 6, 0, false]] as const)(
  'identifies the visible surface at (%f,%f,%f) from the quantized depth pass', (x, y, z, stack) => {
    const { u, v, depth } = project({ x, y, z });
    expect(onLiftStack(Math.floor(u), Math.floor(v), Math.round(depth * 16) / 16)).toBe(stack);
  },
);

it('mounts both beams above the shallow tote at the live alarm boundary', () => {
  const { lower, upper } = warehouse.sensors;
  const tote = architecture.rooms.hall.stock.find(p => p.x === 1 && p.y === 0)!;
  expect(tote.count).toBe(1);
  expect(lower).toBeGreaterThan(.195 + tote.top_height! + .1);
  expect(upper).toBeGreaterThan(lower);
  const g = new Game();
  g.start();
  g.player.pos = pt(fixed.case.x + sensorRadius + .01, fixed.case.y);
  g.security.checkSensors();
  expect(g.security.alarm).toBe(false);
  g.player.pos = pt(fixed.case.x + sensorRadius, fixed.case.y);
  g.security.checkSensors();
  expect(g.security.alarm).toBe(true);
});

it('keeps the K16 lid in front of the locker through its entire swing', () => {
  const sample = (x: number, y: number, z: number) => Math.round((project({ x, y, z }).depth - 32) * 16);
  expect(inFrontOfLocker(sample(3, 6, 2))).toBe(true);
  for (const angle of [0, Math.PI / 4, 1.41]) {
    const x = lockerHinge.x + .889 * Math.sin(angle);
    const y = lockerHinge.y + .889 * Math.cos(angle);
    expect(inFrontOfLocker(sample(x, y, 2.4))).toBe(false);
  }
});
