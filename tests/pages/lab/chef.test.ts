import { expect, test } from 'vitest';
import { Visit } from '../../../src/pages/lab/guest';
import { Chef, route } from '../../../src/pages/lab/chef';
import { stages, initial, cells, conflict, points, rotate, type Item } from '../../../src/pages/lab/layout';

test('Ren completes two orders facing each station from its work cell', () => {
  const chef = new Chef(initial);
  const seen = new Set<string>();
  for (let i=0;i<1800 && chef.servings<2;i++) {
    chef.tick(1/30);
    const frame = chef.frame;
    if (frame.sprite.startsWith('walk')) continue;
    seen.add([frame.x,frame.y,frame.sprite].join(','));
  }
  expect(chef.servings).toBe(2);
  expect([...seen]).toEqual(expect.arrayContaining([
    '0,1,komachi8_180','3,1,sink8_180','1,1,stove8_180','5,1,prep8_180','6,1,prep13_180','4,1,serve1_0',
  ]));
});

test('a rotated fridge changes the approach and a stool forces a detour', () => {
  const items: Item[] = [{kind:'komachi',x:3,y:1,angle:90},{kind:'stool',x:2,y:1,angle:0}];
  const plan = route(items,{x:1,y:1},'komachi')!;
  expect(plan.angle).toBe(270);
  expect(plan.path.at(-1)).toEqual({x:4,y:1});
  expect(plan.path.length).toBe(5);
  for (const p of plan.path) expect(items.flatMap(cells)).not.toContainEqual([p.x,p.y]);
});

test('an inaccessible station stops the shift instead of crossing furniture', () => {
  const chef = new Chef([...initial,{kind:'stool',x:1,y:1,angle:0}]);
  for(let i=0;i<100;i++) chef.tick(.05);
  expect(chef.blocked).toContain('Плита');
  expect(chef.cell).toEqual({x:2,y:1});
});

test('Ren can reach the new floor area after expansion and complete a serving', () => {
  for (const [i,room] of stages.entries()) {
    const items = stages.slice(0,i+1).flatMap(stage => stage.additions);
    const chef = new Chef(items, {x:room.columns-1,y:room.rows-1},room);
    for (let t=0;t<1800 && !chef.servings;t++) chef.tick(1/30);
    expect(chef.servings).toBe(1);
  }
});

test('moving a blocked fridge restores service from the new approach', () => {
  const items = [...initial];
  const fridge = items.findIndex(item => item.kind === 'komachi');
  items[fridge] = rotate(items[fridge]);
  expect(conflict(items, fridge, items[fridge])).toBe('');
  expect(points(items, fridge, items[fridge])[0].blocked).toBe(true);
  const stopped = new Chef(items);
  for (let i=0;i<600 && !stopped.blocked;i++) stopped.tick(1/30);
  expect(stopped.blocked).toContain('Холодильник');
  expect(stopped.frame.door).toBe(0);

  // Like finish(true) in LAB, restart from Ren's current cell after the edit.
  items[fridge] = { ...items[fridge], y: 1 };
  expect(conflict(items, fridge, items[fridge])).toBe('');
  expect(points(items, fridge, items[fridge])[0]).toMatchObject({ x: 1, y: 1, blocked: false });
  const chef = new Chef(items, stopped.cell);
  const occupied = items.flatMap(cells);
  let pickedUp = false;
  for (let frame = 0; frame < 900 && !chef.servings; frame++) {
    chef.tick(1 / 30);
    expect(occupied).not.toContainEqual([chef.cell.x, chef.cell.y]);
    if (chef.frame.label === 'Берёт овощи') {
      expect(chef.cell).toEqual({ x: 1, y: 1 });
      expect(chef.angle).toBe(270);
      pickedUp = true;
    }
  }
  expect(pickedUp).toBe(true);
  expect(chef.servings).toBe(1);
});

test('the fridge opens only at the work cell and shuts before the next task', () => {
  const chef = new Chef(initial);
  const changes = [0];
  for (let i = 0; i < 600; i++) {
    chef.tick(1 / 30);
    const { door, label } = chef.frame;
    if (door !== changes.at(-1)) changes.push(door);
    if (door) {
      expect(label).toBe('Берёт овощи');
      expect(chef.cell).toEqual({ x: 0, y: 1 });
      expect(chef.angle).toBe(180);
    }
  }
  expect(changes).toEqual([0,1,2,3,4,5,6,5,4,3,2,1,0]);
});

test('washing advances only at the sink and stops before Ren walks to the board', () => {
  const chef = new Chef(initial);
  let progress = 0;
  for (let i = 0; i < 600; i++) {
    chef.tick(1 / 30);
    const frame = chef.frame;
    if (frame.wash > 0) {
      expect(frame.label).toBe('Моет овощи');
      expect(chef.cell).toEqual({ x: 3, y: 1 });
      expect(frame.wash).toBeGreaterThan(progress);
      progress = frame.wash;
    }
  }
  expect(progress).toBeGreaterThan(.95);
  expect(chef.frame.wash).toBe(0);
  // Leave the left bypass open so the stool blocks only the sink approach.
  const layout = initial.map(item => item.kind === 'till' ? {...item,x:6,y:4} : item);
  const blocked = new Chef([...layout, {kind:'stool',x:3,y:1,angle:0}]);
  for (let i = 0; i < 1200 && !blocked.blocked; i++) {
    blocked.tick(1 / 30);
    expect(blocked.frame.wash).toBe(0);
  }
  expect(blocked.blocked).toContain('Мойка');
});

test('boiling only advances while Ren is at the stove', () => {
  const chef = new Chef(initial);
  let progress = 0;
  for (let i = 0; i < 450; i++) {
    chef.tick(1 / 30);
    const { boil, label, wash, door } = chef.frame;
    if (boil) {
      expect(label).toBe(boil+1e-9 >= .75 ? 'Кладёт лапшу в миску' : 'Варит лапшу');
      expect(chef.cell).toEqual({ x: 1, y: 1 });
      expect(wash + door).toBe(0);
      expect(boil).toBeGreaterThan(progress);
      progress = boil;
    }
  }
  expect(progress).toBeGreaterThan(.95);
  expect(chef.frame.boil).toBe(0);
});

test.each([0,90,180,270])('Ren fills the bowl before leaving the %i° stove', angle => {
  const stove: Item = {kind:'stove', x:3, y:3, angle};
  const items = [stove];
  const [spot] = points(items,0,stove);
  const chef = new Chef(items,spot);
  chef.tick(1.2);
  const poses = [];
  for (let frame=0; frame<32; frame++) {
    expect(chef.frame).toMatchObject({
      x:spot.x, y:spot.y, angle:(angle+180)%360, work:{station:'stove'},
    });
    poses.push(chef.frame.pose);
    chef.tick(.1);
  }
  expect(poses.slice(20)).toEqual([
    'stove12','stove13','stove14','stove15','noodles0','noodles1',
    'noodles2','noodles3','noodles4','noodles5','noodles6','noodles7',
  ]);
  expect(chef.frame.boil).toBe(0);
});

test('one order fills the bowl at the stove and takes vegetables through the sink to the board', () => {
  const chef = new Chef(initial);
  const stations: string[] = [];
  const bowl = new Set<number>();
  const vegetables = new Set<number>();
  for (let i=0;i<1100 && !chef.servings;i++) {
    chef.tick(1/30);
    const frame = chef.frame;
    const station = frame.work?.station;
    if (station && station !== stations.at(-1)) stations.push(station);
    if (frame.noodle !== undefined) {
      bowl.add(frame.noodle);
      if (frame.noodle < 8) expect(frame).toMatchObject({x:1,y:1,angle:180});
      else if (frame.noodle < 16) expect(frame.work).toBeUndefined();
      else expect(frame).toMatchObject({x:6,y:1,angle:180});
      expect(frame.bowlOnTable).toBe(frame.noodle >= 20);
    }
    if (frame.vegetables !== undefined) vegetables.add(frame.vegetables);
    if (station === 'komachi' || station === 'sink' || station === 'prep' || frame.vegetables !== undefined) {
      expect(frame.bowlOnTable).toBe(true);
    }
    if (frame.pose.startsWith('walk') && !frame.prep) {
      expect(stations.at(-1)).toBe('setdown');
    }
    if (frame.carry !== undefined) expect(frame.bowlOnTable).toBe(false);
  }
  expect(chef.servings).toBe(1);
  expect(stations).toEqual(['stove','setdown','komachi','sink','prep']);
  expect([...bowl]).toEqual(Array.from({length:24},(_,i)=>i));
  expect(vegetables.size).toBe(32);
});

test.each([0,90,180,270])('only the scale receives the filled bowl at a %i° table', angle => {
  const table: Item = {kind:'prep', x:3, y:3, angle};
  const items = [table];
  const [bowl] = points(items,0,table);
  const clip = Chef.preview(items,stages[0],'setdown')!;
  for (const seconds of [0,.35,.4,.75]) {
    clip.seek(seconds);
    expect(clip.actor.frame).toMatchObject({x:bowl.x,y:bowl.y,angle,bowlOnTable:seconds>=.4});
  }
  items.push({kind:'stool',x:bowl.x,y:bowl.y,angle:0});
  expect(Chef.preview(items,stages[0],'setdown')).toBeUndefined();
});

test('Ren slices greens and fills the bowl only at the prep table', () => {
  const chef = new Chef(initial);
  const changes = [0];
  for (let i = 0; i < 900; i++) {
    chef.tick(1 / 30);
    const { prep, wash, boil, door, label } = chef.frame;
    if (prep !== changes.at(-1)) changes.push(prep);
    if (prep) {
      expect(label).toBe('Собирает рамен');
      expect(chef.cell).toEqual({ x: 5, y: 1 });
      expect(wash + boil + door).toBe(0);
    }
  }
  expect(changes).toEqual([0,1,2,3,4,6,7,0]);
});

test('Ren carries one bowl from prep, serves it and clears the counter', () => {
  const chef = new Chef(initial);
  let carried = false, served = false;
  for (let i = 0; i < 900 && !chef.servings; i++) {
    chef.tick(1 / 30);
    const frame = chef.frame;
    if (frame.carry !== undefined) {
      expect(frame.carry).toBe(270);
      expect(frame.serving).toBe(0);
      carried = true;
    }
    if (frame.serving > .7) {
      expect(carried).toBe(true);
      expect(chef.cell).toEqual({ x: 4, y: 1 });
      served = true;
    }
  }
  expect(served).toBe(true);
  expect(chef.frame.serving).toBe(0);
  expect(chef.servings).toBe(1);
});

test('Ren waits at the counter after service until the next guest sits down', () => {
  const chef = new Chef(initial);
  const visit = new Visit(initial,stages[0]);
  let idle = chef.frame;
  let departures = 0;
  for (let i=0; i<2700 && chef.servings<2; i++) {
    const served = chef.servings;
    visit.tick(1/30);
    chef.tick(1/30,visit.hasOrder);
    if (!visit.hasOrder) {
      expect(chef.frame).toEqual(idle);
      if (served === 1 && visit.active) departures++;
    }
    if (chef.servings !== served) {
      expect(visit.hasOrder).toBe(true);
      visit.serve();
      idle = chef.frame;
      expect(idle.label).toBe('Ждёт заказ');
    }
  }
  expect(departures).toBeGreaterThan(0);
  expect(chef.servings).toBe(2);
});

test.each([0,90,180,270])('V7 serves once at 20 fps at a %i° counter', angle => {
  const items: Item[] = [{kind:'bar', x:3, y:3, angle}];
  const chef = new Chef(items);
  // Start at the end of prep, then let routing choose the serving cell.
  chef.step = 4;
  chef.tick(2.56);
  for (let i=0; i<20 && chef.path.length; i++) chef.tick(.6);
  const position = chef.cell;
  for (let frame=1; frame<=61; frame++) {
    expect(chef.frame).toMatchObject({
      ...position, angle, sprite:'serve'+frame+'_'+angle, serveFrame:frame,
      carry:undefined, door:0, prep:0,
    });
    expect(chef.servings).toBe(0);
    chef.tick(.05);
  }
  expect(chef.servings).toBe(1);
  expect(chef.frame).toMatchObject({sprite:'idle_'+angle, serveFrame:0});
});

test.each([0,90,180,270])('prep at %i° moves from board to bowl before adding toppings', angle => {
  const table: Item = {kind:'prep', x:3, y:3, angle};
  const items = [table];
  const [bowl, board] = points(items,0,table);
  const chef = new Chef(items,board);
  chef.step = 3;
  chef.tick(2);
  for (const [dt,prep,index] of [[.40,1,4],[.08,2,3],[.24,3,6],[.24,4,6]]) {
    chef.tick(dt);
    expect(chef.frame).toMatchObject({x:board.x,y:board.y,prep,work:{station:'prep',index}});
  }
  chef.tick(.46);
  expect(chef.frame.x).toBeCloseTo((board.x+bowl.x)/2);
  expect(chef.frame.y).toBeCloseTo((board.y+bowl.y)/2);
  expect(chef.frame.prep).toBe(4);
  expect(chef.frame.sprite).toMatch(/^walk/);
  chef.tick(.4);
  expect(chef.frame).toMatchObject({x:bowl.x,y:bowl.y,prep:6,work:{station:'prep'}});

  const blocked = new Chef([...items,{kind:'stool',x:bowl.x,y:bowl.y,angle:0}],board);
  blocked.step = 3;
  blocked.tick(2);
  blocked.tick(1.9);
  expect(blocked.frame).toMatchObject({x:board.x,y:board.y,prep:6});
});
