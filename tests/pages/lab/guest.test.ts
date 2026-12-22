import { expect, test } from 'vitest';
import { Visit, Guest, guestPlace } from '../../../src/pages/lab/guest';
import { cells, entrance, initial, rotate, stages } from '../../../src/pages/lab/layout';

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

test('door clears the threshold before entry and closes behind the guest before seating', () => {
  const room = stages[0];
  const visit = new Visit(initial,room);
  expect(visit.door).toBe(0);
  expect(visit.frame!.y).toBeGreaterThan(room.rows);
  visit.tick(.6);
  expect(visit.door).toBeGreaterThan(0);
  expect(visit.door).toBeLessThan(1);
  visit.tick(.3);
  expect(visit.door).toBe(1);
  expect(visit.frame!.y).toBeGreaterThan(room.rows);
  visit.tick(.5);
  expect(visit.door).toBe(1);
  expect(visit.frame!.y).toBeLessThan(room.rows);
  visit.tick(1);
  expect(visit.door).toBe(0);
  expect(visit.seated).toBeUndefined();
  visit.tick(3.55);
  expect(visit.frame!.sprite).toMatch(/^guest_(8|9|10|11)_90$/);
  visit.tick(1);
  expect(visit.frame).toBeUndefined();
  expect(visit.seated!.seat).toMatchObject({x:1,y:5,angle:90});
  expect(visit.seated!.bowl.x).toBeCloseTo(2.448);
});

test('a blocked aisle prevents a trip through the kitchen', () => {
  const visit = new Visit([...initial,{kind:"stool", x:1,y:6,angle:0},{kind:"stool", x:4,y:6,angle:0}],stages[0]);
  expect(visit.active).toBe(false);
  visit.tick(10);
  expect(visit.door).toBe(0);
  expect(visit.seated).toBeUndefined();
});

test('after eating the guest stands up, clears the door and leaves the chair for the next guest', () => {
  const room = stages[0];
  const visit = new Visit(initial,room);
  visit.tick(10);
  const seat = visit.seated!.seat;
  for (let n = 0; n < 2; n++) {
    visit.serve();
    visit.tick(5.5);
    expect(visit.state).toBe('finished');
    expect(visit.seated!.seat).toBe(seat);
    visit.tick(1.5);
    expect(visit.seated).toBeUndefined();
    expect(visit.frame!.sprite).toBe('guest_11_90');
    visit.tick(.85);
    expect(visit.frame!.sprite).toMatch(/^guest_[0-7]_0$/);
    visit.tick(4.4);
    expect(visit.door).toBe(1);
    expect(visit.frame!.y).toBeGreaterThan(room.rows);
    visit.tick(1.2);
    expect(visit.door).toBe(0);
    expect(visit.frame).toBeUndefined();
    visit.tick(1.7);
    expect(visit.frame!.sprite).toMatch(/^guest_[0-7]_180$/);
    expect(visit.door).toBe(1);
    visit.tick(6);
    expect(visit.seated!.seat).toBe(seat);
    expect(visit.state).toBe('waiting');
  }
});

test('the aisle connects each expanded entrance to the side of the occupied seat', () => {
  const visit = new Visit(initial,stages[0]);
  visit.tick(10);
  visit.serve();
  for (const [i,room] of stages.entries()) {
    const items = stages.slice(0,i+1).flatMap(stage => stage.additions);
    visit.replan(items,room);
    expect(visit.state).toBe('served');
    const seat = visit.seated!.seat;
    const occupied = new Set(items.flatMap(cells).map(([x,y]) => x+','+y));
    const route = new Set<string>();
    visit.tick(7);
    for (let j = 0; j < 300 && visit.frame; j++) {
      const {x,y} = visit.frame;
      const cell = Math.floor(x)+','+Math.floor(y);
      if (cell !== seat.x+','+seat.y) expect(occupied.has(cell)).toBe(false);
      route.add(cell);
      visit.tick(.05);
    }
    expect(route.has(seat.x+','+(seat.y+1))).toBe(true);
    expect(route.has(entrance(room).x+','+room.rows)).toBe(true);
    visit.tick(20);
    expect(visit.seated!.seat).toBe(seat);
    visit.serve();
  }
});

test('both visitors keep their own outfit from the doorway to the table and back', () => {
  for(const [index,look] of ['mechanic','courier'].entries()){
    const visit = new Visit(initial,stages[0],index);
    expect(visit.frame?.look).toBe(look);
    visit.tick(20);
    const angle = visit.seated!.seat.angle;
    expect(visit.portrait).toBe(look+'_11_'+angle);
    visit.serve();
    visit.tick(1);
    expect(visit.portrait).toBe(look+'_12_'+angle);
    visit.tick(7);
    expect(visit.frame?.look).toBe(look);
  }
});
