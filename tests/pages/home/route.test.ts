import lobby from '../../../src/pages/home/lobby.json';
import { doorVisibility } from '../../../src/pages/lab/sightline';
import plan from '../../../src/pages/lab/komachi.json';
import { cells, inside } from '../../../src/pages/lab/layout';
import { heightUnit, project } from '../../../src/pages/lab/camera';
import { camera, crossing, duration, offsets, origins, position, serviceOpening, shopOpening } from '../../../src/pages/home/transit';
import { describe, expect, it } from 'vitest';
import { rooms, spawn, walk } from '../../../src/pages/home/route';

describe('Путь из каморки на склад', () => {
  it('проходит по полу в обе стороны от каждой двери', () => {
    for (const [index, room] of rooms.entries()) {
      const start = index === 0 ? spawn : room.exits.find(e => e.to === index - 1)!;
      const end = room.exits.find(e => e.to === index + 1)!;
      for (const [from, to] of [[start, end], [end, start]]) {
        const path = walk(room, from, to)!;
        expect(path.length).toBeGreaterThan(0);
        expect(path.at(-1)).toEqual({ x: to.x, y: to.y });
        let previous = from;
        for (const cell of path) {
          expect(Math.abs(cell.x - previous.x) + Math.abs(cell.y - previous.y)).toBe(1);
          previous = cell;
        }
      }
    }
  });

  it('не прокладывает путь через постель, кухню, автомат и за пределы этажа', () => {
    expect(walk(rooms[0], spawn, { x: 0, y: 1 })).toBeUndefined();
    expect(walk(rooms[0], spawn, { x: 5, y: 1 })).toBeUndefined();
    expect(walk(rooms[1], rooms[1].exits[0], { x: 1, y: 2 })).toBeUndefined();
    expect(walk(rooms[2], rooms[2].exits[0], { x: 3, y: 0 })).toBeUndefined();
  });
});

describe('Общая геометрия помещений', () => {
  for (const [from,to] of [[0,1],[1,2]]) {
    it('совмещает оба края порога ' + rooms[from].title + ' → ' + rooms[to].title, () => {
      const trip = crossing(from,to);
      const forward = to === 1 ? {x:1,y:0} : {x:0,y:1};
      expect(trip.end.x - trip.start.x).toBe(forward.x);
      expect(trip.end.y - trip.start.y).toBe(forward.y);
      // The platform lip is the start of the neighbouring floor.
      for (const lane of [0,2]) {
        const [u,v] = project(rooms[from], trip.start.x-origins[from].x+forward.x+lane*forward.y,
          trip.start.y-origins[from].y+forward.y+lane*forward.x);
        const [x,y] = project(rooms[to],trip.end.x-origins[to].x+lane*forward.y,
          trip.end.y-origins[to].y+lane*forward.x);
        expect(x+offsets[to].x-u-offsets[from].x).toBe(0);
        expect(y+offsets[to].y-v-offsets[from].y).toBe(0);
      }
    });
    it('возвращает Рэна и камеру по тому же пути без скачка', () => {
      const trip = crossing(from,to);
      const back = crossing(to,from);
      for (const t of [0,.15,.5,.75,1]) {
        trip.elapsed = t*duration;
        back.elapsed = (1-t)*duration;
        const p = position(trip), q = position(back);
        expect(p.x).toBeCloseTo(q.x);
        expect(p.y).toBeCloseTo(q.y);
        const a = camera(from,trip,390,630), b = camera(to,back,390,630);
        expect(a.x).toBeCloseTo(b.x);
        expect(a.y).toBeCloseTo(b.y);
        expect(a.scale).toBeCloseTo(b.scale);
        if (t === 1) {
          expect(p).toEqual(trip.end);
          expect(a).toEqual(camera(to,undefined,390,630));
        }
      }
    });
  }
});

describe('Планировка мирного этажа', () => {
  for (const [i, room] of rooms.entries()) {
    it(room.title + ' — мебель размещена на полу, проходы и старт свободны', () => {
      const busy = new Set<string>();
      const check = (x: number, y: number) => {
        const key = x + ',' + y;
        expect(Number.isInteger(x) && Number.isInteger(y) && inside(x, y, room), key).toBe(true);
        expect(busy.has(key), 'Занята клетка ' + key).toBe(false);
        return key;
      };
      for (const item of room.items) {
        for (const [x, y] of cells(item)) busy.add(check(x, y));
      }
      for (const {x, y} of room.blocked ?? []) busy.add(check(x, y));
      if (i === 0) check(spawn.x, spawn.y);
      for (const exit of room.exits) {
        check(exit.x, exit.y);
        if (exit.to === rooms.length) continue; // Лифт запускает отдельную миссию.
        const neighbor = rooms[exit.to];
        expect(neighbor.exits.filter(e => e.to === i)).toHaveLength(1);
        const {start, end} = crossing(i, exit.to);
        // Both lanes must remain clear even when only one is used for navigation.
        const x = exit.x + Number(start.y !== end.y);
        const y = exit.y + Number(start.x !== end.x);
        check(x, y);
        expect(walk(room, exit, {x, y})).toHaveLength(1);
      }
    });
  }
});

it('оставляет обе полосы свободными от полок при выходе в зал', () => {
  const { passage, serviceDoor, shelves } = plan;
  expect(serviceDoor.span).toBe(2);
  expect(rooms[0].columns-plan.landing.x).toBe(-passage.x);
  for (let y=0;y<rooms[0].rows;y++) {
    const path = walk(rooms[0],spawn,{x:plan.landing.x,y});
    expect(!!path).toBe(y>=plan.landing.y && y<plan.landing.y+serviceDoor.span);
  }
  expect(Math.round(serviceDoor.height * heightUnit)).toBe(372);
  for (let lane=0;lane<serviceDoor.span;lane++) {
    const start = {x:0, y:passage.y+lane};
    expect(walk(rooms[1], start, {...start,x:2})).toHaveLength(2);
  }
  for (const x of shelves) expect(x - .27).toBeGreaterThan(serviceDoor.span);
});

describe('Общая створка каморки и лапшичной', () => {
  for (const [from,to] of [[0,1],[1,0],[1,2],[2,1]]) {
    const opening = Math.max(from,to) === 1 ? serviceOpening : shopOpening;
    it('сохраняет положение створки при смене комнаты ' + from + ' → ' + to, () => {
      const trip = crossing(from,to);
      const start = rooms[from].exits.find(e => e.to === to)!;
      const end = rooms[to].exits.find(e => e.to === from)!;
      let previous = opening(from,start);
      expect(previous).toBe(from < to ? 1 : 0);
      for (let i=0;i<=100;i++) {
        trip.elapsed = duration*i/100;
        const open = opening(from,start,trip);
        if (!i) expect(open).toBe(previous);
        if (from < to) expect(open).toBeLessThanOrEqual(previous);
        else expect(open).toBeGreaterThanOrEqual(previous);
        if (i>=27 && i<=73) expect(open).toBe(1);
        previous = open;
      }
      expect(previous).toBe(opening(to,end));
    });
  }

  it('оставляет дверь каморки закрытой при переходе в коридор', () => {
    const trip = crossing(1,2);
    trip.elapsed = duration/2;
    expect(serviceOpening(1,trip.start,trip)).toBe(0);
  });
});

it('сохраняет обе полосы будущего продолжения холла свободными', () => {
  const hall = rooms[2];
  const {y,span} = lobby.expansion;
  for (let lane=y;lane<y+span;lane++) {
    for (const exit of hall.exits) expect(walk(hall,exit,{x:hall.columns-1,y:lane})).toBeDefined();
  }
});

it('убирает переднюю дверь из линии обзора и оставляет гостей видимыми', () => {
  const quarters = rooms[0], shop = rooms[1];
  expect(doorVisibility(quarters,{x:quarters.columns,y:3},[{x:4.5,y:1.5}])).toBeLessThan(.15);
  const door = {x:shop.exits[1].x+1,y:shop.rows};
  const chairs = shop.items.filter(i=>i.kind==='chair').map(({x,y})=>({x:x+.5,y:y+.5}));
  expect(doorVisibility(shop,door,chairs)).toBe(1);
  expect(doorVisibility(shop,door,[{x:door.x-1,y:door.y-1}])).toBeLessThan(.15);
  expect(walk(shop,shop.exits[0],{x:door.x-2,y:door.y-1})).toBeUndefined();
});
