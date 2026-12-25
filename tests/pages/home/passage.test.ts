import { expect, it } from 'vitest';
import { ductTime, hatch } from '../../../src/pages/home/duct';
import { RoomPassage } from '../../../src/pages/home/passage';
import { approach, rooms } from '../../../src/pages/home/route';
import { duration, position, world } from '../../../src/pages/home/transit';

it('crosses each door in both directions and reports the far threshold only once', () => {
  for (const [index, room] of rooms.entries()) {
    for (const exit of room.exits) {
      if (exit.to >= rooms.length) continue;
      const passage = RoomPassage.begin(index, exit, exit, true)!;
      const trip = passage.trip!;
      expect(position(trip)).toEqual(world(index, exit));
      expect(passage.advance(duration / 2)).toBeUndefined();
      expect(trip.elapsed).toBe(duration / 2);
      const entry = passage.advance(duration)!;
      expect(entry.index).toBe(exit.to);
      expect(entry.revealed).toBe(false);
      expect(entry.start).toMatchObject({ to: index });
      expect(position(trip)).toEqual(world(entry.index, entry.start));
      expect(passage.advance(duration)).toBeUndefined();
    }
  }
});

it.each([0, 3])('moves the planter in both directions in room %i without moving Ren', index => {
  const pos = approach(rooms[index]);
  const exit = { ...pos, to: index, movePlant: true, label: '' };
  for (const revealed of [false, true]) {
    const passage = RoomPassage.begin(index, exit, pos, revealed)!;
    expect(passage.trip).toBeUndefined();
    expect(passage.planter).toBe(Number(revealed));
    expect(passage.advance(.325)).toBeUndefined();
    expect(passage.planter).toBeCloseTo(.5);
    expect(passage.advance(.325)).toEqual({ index, start: pos, revealed: !revealed });
    expect(passage.planter).toBe(Number(!revealed));
    expect(passage.advance(1)).toBeUndefined();
  }
});

it.each([0, 3])('keeps the hatch open when emerging from room %i', index => {
  const exit = hatch(index)!;
  const passage = RoomPassage.begin(index, exit, exit, true)!;
  expect(passage.trip?.duct).toBe(true);
  expect(passage.advance(ductTime - .01)).toBeUndefined();
  expect(passage.advance(.02)).toEqual({ index: exit.to, start: hatch(exit.to), revealed: true });
});

it('leaves lift boarding to the technical floor journey', () => {
  const lift = rooms[3].exits[1];
  expect(RoomPassage.begin(3, lift, lift, false)).toBeUndefined();
});
