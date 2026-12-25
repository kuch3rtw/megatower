import { expect, it } from 'vitest';
import { Chef } from '../../../src/pages/lab/chef';
import { Diners, kitchen, stations, cookStart, furniture, room } from '../../../src/pages/lab/komachi';
import { Visit } from '../../../src/pages/lab/guest';
import { size, conflict } from '../../../src/pages/lab/layout';

it('keeps the counter accessible from the kitchen and the main entrance clear', () => {
  furniture.forEach((item, i) => expect(conflict(furniture, i, item, room)).toBe(''));
  stations.forEach((item, i) => expect(conflict(stations, i, item, kitchen)).toBe(''));
  const chef = new Chef(stations, cookStart, kitchen);
  for (let frame = 0; frame < 2400 && chef.servings < 2; frame++) {
    chef.tick(1 / 30);
    expect(chef.frame.y).toBeLessThan(3);
    expect(chef.blocked).toBe('');
  }
  expect(chef.servings).toBe(2);
});

it('seats guests across the tables and reuses the aisle for later visits', () => {
  const diners = new Diners();
  expect(diners.visits.filter(v => v.seated)).toHaveLength(6);
  expect(new Set(diners.visits.map(v=>v.seated?.table.kind)).size).toBe(4);
  const seats = Array.from({length:11},(_,i) => {
    const guest = new Visit(furniture,room,i);
    guest.tick(30);
    return guest.seated!.seat;
  });
  expect(new Set(seats).size).toBe(11);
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
        expect(bowl.x).toBeLessThan(table.x + size(table)[0]);
        expect(bowl.y).toBeGreaterThan(table.y);
        expect(bowl.y).toBeLessThan(table.y + size(table)[1]);
      }
    });
  }
  expect(together).toBe(true);
  expect(eating).toEqual(new Set([0, 180, 270]));
  expect(Math.min(...departures)).toBeGreaterThanOrEqual(2);
});

it.each([['morning',3],['lunch',9],['evening',6],['night',1]] as const)(
  'keeps seats distinct during %s service', (service,count) => {
    const diners = new Diners(service);
    const seats = diners.visits.map(v=>v.seated!.seat);
    expect(seats).toHaveLength(count);
    expect(new Set(seats).size).toBe(count);
  }
);

it('allows all eleven guests to approach, eat, leave and return twice', () => {
  const capacity = {stool:0, bench:0, chair:0};
  for (let i=0;i<11;i++) {
    const guest = new Visit(furniture,room,i);
    expect(guest.available).toBe(true);
    guest.tick(30);
    const seat = guest.seated!.seat;
    expect(guest.seated!.lift).toBeCloseTo(seat.kind==='chair' ? 0 : .265,2);
    capacity[seat.kind as keyof typeof capacity]++;
    const busy = furniture.filter(f=>f!==seat).flatMap(f=>{
      const [w,h] = size(f);
      return Array.from({length:w*h},(_,n)=>[f.x+n%w,f.y+Math.floor(n/w)]);
    });
    for (let trip=0;trip<2;trip++) {
      guest.serve();
      guest.tick(7);
      expect(guest.departing).toBe(true);
      for (let step=0;step<650 && !guest.seated;step++) {
        guest.tick(.08);
        const point = guest.frame;
        if (!point) continue;
        if (busy.some(([x,y])=>Math.floor(point.x)===x && Math.floor(point.y)===y))
          throw Error('Guest '+i+' intersects furniture at '+point.x+', '+point.y);
      }
      expect(guest.seated?.seat).toBe(seat);
    }
  }
  expect(capacity).toEqual({stool:4,bench:3,chair:4});
  expect(new Visit(furniture,room,11).available).toBe(false);
});

it('keeps the window aisle clear between the double and single tables', () => {
  const booths = new Diners('lunch').visits.flatMap(v=>v.seated?.seat.kind==='bench' ? [v.seated] : []);
  expect(booths.map(b=>b.seat.x)).toEqual([3,4,6]);
  expect(booths.map(b=>size(b.table)[0])).toEqual([2,2,1]);
});
