import { expect, test } from 'vitest';
import { Guest, guestPlace } from '../../../src/pages/lab/guest';
import { initial, rotate, stages } from '../../../src/pages/lab/layout';

test('a bowl is served only at a compatible seat, including after expansion', () => {
  const room = stages[0];
  const place = guestPlace(initial,room)!;
  expect(place.bowl.x).toBeCloseTo(2.448);
  expect(place.bowl.y).toBeCloseTo(5.469);
  expect(guestPlace(initial.map(i => i === place.seat ? rotate(i) : i),room)).toBeUndefined();
  expect(guestPlace(initial.filter(i => i !== place.table),room)).toBeUndefined();
  expect(guestPlace(stages.flatMap(s => s.additions),stages[2])).toEqual(place);
});

test('one serving gives three bites, an empty bowl and a clear table', () => {
  const guest = new Guest();
  expect(guest.state).toBe('waiting');
  for (let meal = 0; meal < 2; meal++) {
    guest.serve();
    for (let bite = 0; bite < 3; bite++) {
      expect(guest.state).toBe('served');
      guest.tick(.8);
      expect(guest.state).toBe('eating');
      guest.tick(1.01);
    }
    expect(guest.state).toBe('finished');
    guest.tick(1.6);
    expect(guest.state).toBe('waiting');
  }
});
