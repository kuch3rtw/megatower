import { expect, it } from 'vitest';
import { Chef } from '../../../src/pages/lab/chef';
import { Diners, cookStart, furniture, room } from '../../../src/pages/lab/komachi';
import { Visit } from '../../../src/pages/lab/guest';
import { conflict } from '../../../src/pages/lab/layout';

it('keeps the counter accessible from the kitchen and the main entrance clear', () => {
  furniture.forEach((item, i) => expect(conflict(furniture, i, item, room)).toBe(''));
  const chef = new Chef(furniture, cookStart, room);
  for (let frame = 0; frame < 2400 && chef.servings < 2; frame++) {
    chef.tick(1 / 30);
    expect(chef.frame.x).toBe(1);
  }
  expect(chef.servings).toBe(2);
});

it('seats guests across both tables and reuses the aisle for later visits', () => {
  const diners = new Diners();
  expect(diners.visits.filter(v => v.seated)).toHaveLength(6);
  expect(new Set(diners.visits.map(v=>v.seated?.table)).size).toBe(2);
  const seats = Array.from({length:8},(_,i) => {
    const guest = new Visit(furniture,room,i);
    guest.tick(30);
    return guest.seated!.seat;
  });
  expect(new Set(seats).size).toBe(8);
  const departures = diners.visits.map(()=>0);
  const eating = new Set<number>();
  let together = false;
  for (let frame = 0; frame < 10500; frame++) {
    const leaving = diners.visits.map(g => g.departing);
    diners.tick(1 / 30);
    if (diners.visits.every(g => g.seated)) together = true;
    expect(diners.visits.filter(g => g.active).length).toBeLessThanOrEqual(1);
    diners.visits.forEach((g, i) => {
      if (!leaving[i] && g.departing) departures[i]++;
      if (g.state === 'eating' && g.seated) {
        const { seat, table, bowl } = g.seated;
        eating.add(seat.angle);
        expect(bowl.x).toBeGreaterThan(table.x);
        expect(bowl.x).toBeLessThan(table.x + 2);
        expect(bowl.y).toBeGreaterThan(table.y);
        expect(bowl.y).toBeLessThan(table.y + 2);
      }
    });
  }
  expect(together).toBe(true);
  expect(eating).toEqual(new Set([0, 180]));
  expect(Math.min(...departures)).toBeGreaterThanOrEqual(2);
});
