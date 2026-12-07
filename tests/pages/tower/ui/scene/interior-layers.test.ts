import { expect, test } from 'vitest';
import { boothPlacement } from '../../../../../src/pages/tower/ui/scene/booth-art';
import { occupiedLayer } from '../../../../../src/pages/tower/ui/scene/interior-layers';
import { counterSlots } from '../../../../../src/entities/tower';

test('mirrors cushion and tabletop attachment points with the booth', () => {
  const room = { x: 2, y: 3 };
  const footprint = [1, 1, 2, 2] as const;
  const normal = boothPlacement(room, footprint, false);
  const mirrored = boothPlacement(room, footprint, true);
  expect(normal.booth.tabletop.x).toBeGreaterThan(normal.booth.cushion.x);
  expect(mirrored.booth.tabletop.x).toBeLessThan(mirrored.booth.cushion.x);
  expect(normal.booth.cushion.y).toBeCloseTo(mirrored.booth.cushion.y);
  expect(normal.booth.cushion.x + mirrored.booth.cushion.x).toBeCloseTo(2 * normal.point.x);
});

test('the apron stays visible between the counter surface and front layer in both orientations', () => {
  for (const rotated of [false, true]) {
    const slots = counterSlots({ column: 0, row: 0, rotated });
    const worker = occupiedLayer(slots.find(slot => slot.role === 'worker')!);
    expect(worker).toBeGreaterThan(0.5);
    expect(worker).toBeLessThan(1);
    expect(occupiedLayer(slots.find(slot => slot.role === 'visitor')!)).toBeGreaterThan(0.5);
  }
});

test('a booth visitor sits behind the tabletop in both facings', () => {
  const seat = counterSlots({ column: 0, row: 0, rotated: false })[0];
  for (const facing of [{ x: 1, y: 0 }, { x: 0, y: -1 }]) {
    const depth = occupiedLayer({ ...seat, pose: 'seated', facing }, true);
    expect(depth).toBeGreaterThan(0);
    expect(depth).toBeLessThan(0.5);
  }
});
