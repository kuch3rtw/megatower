import quarters from '../../../src/pages/home/quarters.json';
import duct from '../../../src/pages/home/duct.json';
import anchors from '../../../art/home/homeDuct.anchors.json';
import bounds from '../../../art/home/homeDuct.bounds.json';
import { channelAt, length, ductAnchor, ductFrame, ductTime, ductTrip } from '../../../src/pages/home/duct';
import { walkStillOpen } from '../../../src/entities/shift';
import lobby from '../../../src/pages/home/lobby.json';
import { doorVisibility } from '../../../src/pages/lab/sightline';
import plan from '../../../src/pages/lab/komachi.json';
import { cells, inside } from '../../../src/pages/lab/layout';
import { heightUnit, project } from '../../../src/pages/lab/camera';
import { camera, diningOpening, crossing, duration, offsets, origins, position, serviceOpening, shopOpening } from '../../../src/pages/home/transit';
import { describe, expect, it } from 'vitest';
import { hubEntry, approach, planterCell, rooms, spawn, walk, planWalk } from '../../../src/pages/home/route';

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
    expect(walk(rooms[1], rooms[1].exits[0], { x: 1, y: 3 })).toBeUndefined();
    expect(walk(rooms[3], rooms[3].exits[0], { x: 3, y: 0 })).toBeUndefined();
  });
});

describe('Общая геометрия помещений', () => {
  for (const [from,to] of [[0,1],[1,2],[2,3]]) {
    it('совмещает оба края порога ' + rooms[from].title + ' → ' + rooms[to].title, () => {
      const trip = crossing(from,to);
      const forward = to <= 2 ? {x:1,y:0} : {x:0,y:1};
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

it('оставляет проход от каморки до зала в обеих полосах кухни', () => {
  const { passage, serviceDoor } = plan;
  expect(serviceDoor.span).toBe(2);
  expect(rooms[0].columns-plan.landing.x).toBe(-passage.x);
  for (let y=0;y<rooms[0].rows;y++) {
    const path = walk(rooms[0],spawn,{x:plan.landing.x,y});
    expect(!!path).toBe(y>=plan.landing.y && y<plan.landing.y+serviceDoor.span);
  }
  expect(Math.round(serviceDoor.height * heightUnit)).toBe(372);
  for (let lane=0;lane<serviceDoor.span;lane++) {
    const start = {x:0, y:passage.y+lane};
    const {sideLanding} = plan.kitchen;
    expect(sideLanding.span).toBe(serviceDoor.span);
    expect(walk(rooms[1], start, {...start,x:sideLanding.x})).toHaveLength(sideLanding.x);
  }
  for (const exit of rooms[2].exits) expect(walk(rooms[2],plan.diningStart,exit)).toBeDefined();
  for (let y=0;y<plan.kitchen.sideLanding.y;y++)
    expect(walk(rooms[1],rooms[1].exits[0],{x:plan.kitchen.sideLanding.x,y})).toBeUndefined();
});

describe('Общая створка каморки и лапшичной', () => {
  for (const [from,to] of [[0,1],[1,0],[1,2],[2,1],[2,3],[3,2]]) {
    const opening = [serviceOpening,diningOpening,shopOpening][Math.max(from,to)-1];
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
  const hall = rooms[3];
  const {y,span} = lobby.expansion;
  for (let lane=y;lane<y+span;lane++) {
    for (const exit of hall.exits) expect(walk(hall,exit,{x:hall.columns-1,y:lane})).toBeDefined();
  }
});

it('убирает переднюю дверь из линии обзора и оставляет гостей видимыми', () => {
  const quarters = rooms[0], shop = rooms[2];
  expect(doorVisibility(quarters,{x:quarters.columns,y:3},[{x:4.5,y:1.5}])).toBeLessThan(.15);
  const door = {x:shop.exits[1].x+1,y:shop.rows};
  expect(door.x).toBeGreaterThanOrEqual(1);
  const chairs = shop.items.filter(i=>['chair','stool','bench'].includes(i.kind)).map(({x,y})=>({x:x+.5,y:y+.5}));
  expect(doorVisibility(shop,door,chairs)).toBe(1);
  expect(doorVisibility(shop,door,chairs,shop.exits[0])).toBeLessThan(.15);
  expect(doorVisibility(shop,door,chairs,{x:7,y:2})).toBe(1);
  expect(doorVisibility(shop,door,[{x:door.x-1,y:door.y-1}])).toBeLessThan(.15);
  expect(walk(shop,shop.exits[0],{x:door.x+1,y:door.y-1})).toBeUndefined();
});

it('проверяет оставшиеся шаги до выхода после остановки между клетками', () => {
  const area = rooms[0], exit = area.exits[0];
  const steps = walk(area,spawn,exit)!;
  const pos = {x:(spawn.x+steps[0].x)/2,y:(spawn.y+steps[0].y)/2};
  expect(walkStillOpen(pos,steps,(a,b) => walk(area,a,b))).toBe(true);
  const closed = {...area,blocked:[...area.blocked!,steps[1]]};
  expect(walkStillOpen(pos,steps,(a,b) => walk(closed,a,b))).toBe(false);
});

it('совмещает раздачу кухни с четырьмя местами у стойки и оставляет подход к автомату', () => {
  const [,kitchen,hall] = rooms;
  const counters = (i:number) => rooms[i].items.filter(item=>item.kind==='bar')
    .flatMap(cells).map(([x,y])=>({x:origins[i].x+x, y:origins[i].y+y}));
  const prep = counters(1);
  expect(prep).toHaveLength(4);
  expect(counters(2)).toEqual(prep.map(({x,y})=>({x:x+1,y})));
  const ticket = hall.items.find(item=>item.kind==='ticket')!;
  expect(walk(hall,hall.exits[1],{x:ticket.x,y:ticket.y+1})).toBeDefined();
  expect(walk(kitchen,kitchen.exits[0],plan.cookStart)).toBeUndefined();
});

it('previews the complete remaining step before turning or resuming between cells', () => {
  const hall = rooms[2];
  const next = {x:3,y:5}, target = {x:4,y:5};
  expect(planWalk(hall,{x:3,y:5.75},next,target)).toEqual([next,target]);
  expect(planWalk(hall,{x:3,y:5.25},undefined,target)).toEqual([next,target]);
  expect(planWalk(hall,next,undefined,target)).toEqual([target]);
  expect(planWalk(hall,next,undefined,{x:3,y:4})).toBeUndefined();
});

it('uses the same routes for door previews and walks in every hub room', () => {
  for (const room of rooms) {
    const start = room===rooms[0] ? spawn : room.exits[0];
    for (const exit of room.exits) {
      expect(planWalk(room,start,undefined,exit)).toEqual(walk(room,start,exit));
    }
  }
});


it('оставляет оба люка доступными без прохода через лапшичную', () => {
  for (const [i,hatch,start] of [[0,duct.quarters,spawn],[3,duct.lobby,lobby.lift]] as const) {
    for (const end of [start,...rooms[i].exits]) {
      expect(walk(rooms[i],end,hatch)).toBeUndefined();
      expect(walk(rooms[i],end,approach(rooms[i]))).toBeDefined();
      expect(walk(rooms[i],end,hatch,true)?.at(-1)).toEqual(hatch);
      expect(walk(rooms[i],hatch,end,true)?.at(-1)).toMatchObject({x:end.x,y:end.y});
    }
  }
});

it('совмещает оба люка с нижним уровнем и сохраняет проекцию на обратном пути', () => {
  const out = ductTrip(0), back = ductTrip(3);
  const frame = (trip:typeof out,elapsed:number) => ductFrame({...trip,elapsed},390,610);
  for (const trip of [out,back]) {
    expect(frame(trip,0).view).toEqual(camera(trip.from,undefined,390,610));
    expect(frame(trip,ductTime).view).toEqual(camera(trip.to,undefined,390,610));
    expect(frame(trip,0).pose.height).toBe(0);
    expect(frame(trip,ductTime/2).pose.height).toBe(duct.depth);
  }
  for (let i=0;i<=100;i++) {
    const t = i*ductTime/100;
    const a=frame(out,t), b=frame(back,ductTime-t);
    expect(a.u).toBeCloseTo(b.u);
    expect(a.v).toBeCloseTo(b.v);
    expect(a.view.x).toBeCloseTo(b.view.x);
    expect(a.view.y).toBeCloseTo(b.view.y);
  }
});

it('совмещает оба проёма и середину поворота с проекцией камеры Blender', () => {
  const trip = ductTrip(0);
  const {cx,cy} = ductFrame(trip,390,610);
  expect(length).toBeCloseTo(anchors.distance,6);
  const turn = trip.end.y-trip.start.y-duct.radius+duct.radius*Math.PI/4;
  for (const [d,z,anchor] of [[0,0,anchors.quarters],[turn,-duct.depth,anchors.turn],[length,0,anchors.lobby]] as const) {
    const p = channelAt(d);
    const [u,v] = project(rooms[1],p.x+.5,p.y+.5,z);
    expect(u-cx+duct.shaft[0]/2).toBeCloseTo(anchor[0],2);
    expect(v-cy+duct.shaft[1]/2).toBeCloseTo(anchor[1],2);
  }
});

it('целиком помещает вентиляцию в кадр и не ведёт камеру за Рэном внутри', () => {
  for (const [w,h] of [[320,340],[390,610],[844,320],[1150,600]]) {
    const trip = ductTrip(0);
    const frame = (part:number) => ductFrame({...trip,elapsed:part*ductTime},w,h);
    const {view,cx,cy} = frame(.5);
    for (const part of [.2,.4,.6,.8]) expect(frame(part).view).toEqual(view);
    const x = w/2+(cx-duct.shaft[0]/2-view.x)*view.scale;
    const y = (h-42)/2+(cy-duct.shaft[1]/2-view.y)*view.scale;
    expect(x+bounds.left*view.scale).toBeGreaterThan(0);
    expect(x+bounds.right*view.scale).toBeLessThan(w);
    expect(y+bounds.top*view.scale).toBeGreaterThanOrEqual(h*.05);
    expect(y+bounds.bottom*view.scale).toBeLessThan(h*.95);
  }
});

it('оставляет кашпо у изножья и проходы к сейфу и кухне в обоих положениях', () => {
  const room = rooms[0];
  const { bunk, safe } = quarters.fixtures;
  expect(planterCell(room)).toEqual({ x: bunk.x, y: room.rows - 1 });
  expect(planterCell(room, 1)).toEqual({ x: bunk.x, y: bunk.y + bunk.depth });
  for (const open of [false, true]) {
    expect(walk(room, spawn, { x: safe.x, y: safe.y + safe.depth }, open)).toBeDefined();
    expect(walk(room, spawn, room.exits[0], open)).toBeDefined();
    expect(walk(room, spawn, approach(room), open)).toBeDefined();
  }
});

it('переносит препятствие вместе с кашпо и оставляет доступ к люку и обычной двери', () => {
  for (const room of [rooms[0],rooms[3]]) {
    const start = approach(room);
    const closed = planterCell(room)!, parked = planterCell(room,1)!;
    expect(walk(room,start,parked,true)).toBeUndefined();
    expect(walk(room,start,closed,true)?.at(-1)).toEqual(closed);
    expect(walk(room,closed,start,true)?.at(-1)).toEqual(start);
    for (const exit of room.exits) expect(walk(room,start,exit,true)).toBeDefined();
  }
});

it('сверяет положение фигуры с глубиной в координатах канала на всём повороте', () => {
  const trip = ductTrip(0);
  for (let i=0;i<=100;i++) {
    const f=ductFrame({...trip,elapsed:ductTime*i/100},390,610);
    const anchor=ductAnchor(f);
    const x=f.p.x-(trip.start.x+trip.end.x)/2;
    const y=f.p.y-(trip.start.y+trip.end.y)/2;
    const z=duct.depth-f.pose.height;
    expect(anchor.u).toBeCloseTo(duct.shaft[0]*.375+96*(x-y));
    expect(anchor.v).toBeCloseTo(duct.shaft[1]*.375+48*(x+y)-96*Math.sqrt(1.5)*z);
    expect(anchor.depth).toBeCloseTo(40-Math.sqrt(3/8)*(x+y)-z*.5);
  }
});

it('связывает оба входа каморки и все места действий при обоих положениях кашпо', () => {
  const room = rooms[0];
  const points = [spawn, approach(room), room.exits[0], ...Object.values(quarters.actions).map(a => a.at)];
  for (const open of [false,true]) for (const from of points) for (const to of points) {
    if (from !== to) expect(walk(room, from, to, open)).toBeDefined();
  }
});

it('начинает игру в каморке и сохраняет отдельный маршрут возврата со склада',()=>{
  for (const start of ['menu',undefined,'dining']) {
    expect(hubEntry(start)).toEqual({index:0,point:quarters.actions.bunk.at});
  }
  expect(hubEntry('technical')).toMatchObject({index:3,point:{x:lobby.lift.x,y:lobby.lift.y,to:4}});
});
