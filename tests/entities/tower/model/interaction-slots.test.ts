import { expect, test } from 'vitest';
import { SlotReservations } from '../../../../src/entities/tower/model/interaction-slots';
import { counterSlots, placedFurniture } from '../../../../src/entities/tower/model/room-grid';

test('rotation and relocation transform the approach, pose anchor and facing together', () => {
  const booth = (column: number, row: number, rotated: boolean) => placedFurniture('booth:0:0', {
    name: 'booth', base: [0, 0, 2, 1], baseStops: [{ x: 2.25, y: 0.25 }],
    placement: { column, row, rotated }
  }).slots[0];
  const initial = booth(0, 0, false);
  expect(initial).toMatchObject({
    approach: { x: 2.25, y: 0.25 }, anchor: { x: 1.35, y: 0.25 },
    facing: { x: -1, y: 0 }, role: 'visitor', pose: 'seated'
  });
  expect(booth(1, 2, true)).toMatchObject({
    id: initial.id, approach: { x: 1.75, y: 4.25 }, anchor: { x: 1.75, y: 3.35 },
    facing: { x: -0, y: -1 }, role: 'visitor', pose: 'seated'
  });
  expect(booth(0, 0, false)).toEqual(initial);
  expect(counterSlots({ column: 0, row: 0, rotated: true }).filter(slot => slot.role === 'worker'))
    .toMatchObject([{ action: 'serve', facing: { x: -0, y: 1 } }]);
});

test('reservation excludes both duplicate occupants and duplicate assignments', () => {
  const slots = new SlotReservations();
  expect(slots.reserve('booth', 1)).toBe(true);
  expect(slots.reserve('booth', 2)).toBe(false);
  expect(slots.reserve('counter', 1)).toBe(false);
  slots.release(1);
  expect(slots.reserve('booth', 2)).toBe(true);
  slots.clear();
  expect(slots.reserve('booth', 1)).toBe(true);
});
