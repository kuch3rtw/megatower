import { expect, test } from 'vitest';
import { stages, entrance, initial, cells, conflict, rotate, points, size, specs, keyOf } from '../../../src/pages/lab/layout';

test('Blender layout fits and all approaches are available, including seated guests', () => {
  initial.forEach((item,i) => {
    expect(conflict(initial,i,item)).toBe('');
    expect(points(initial,i,item).every(p => !p.blocked)).toBe(true);
  });
  expect(points(initial,4,initial[4]).filter(p => p.guest)).toHaveLength(2);
});

test('each equipment orientation uses its own metadata and keeps its origin', () => {
  for (const item of initial) {
    if (item.kind === 'stool') continue;
    let current = item;
    for (let i=0; i<4; i++) {
      expect(specs[keyOf(current)]).toBeDefined();
      expect(size(rotate(current))).toEqual([...size(current)].reverse());
      current = rotate(current);
    }
    expect(current).toEqual(item);
  }
  expect(cells(rotate(initial[1]))).toEqual([[1,0],[1,1]]);
  expect(points(initial,1,rotate(initial[1]))[0]).toMatchObject({x:2,y:1});
});
test('bounds, occupied cells and blocked approaches are distinguished', () => {
  const bar = initial[4];
  expect(conflict(initial,4,rotate(bar))).toBe('Место занято');
  expect(conflict(initial,4,{...bar,x:11})).toBe('За границей комнаты');
  expect(conflict(initial,4,{...bar,y:-1})).toBe('За границей комнаты');
  expect(conflict(initial,4,{...rotate(bar),y:11})).toBe('За границей комнаты');
  expect(points(initial,0,rotate(initial[0]))[0].blocked).toBe(true);
});

test('five tables have four matching chairs each, and detect a turned chair', () => {
  const all = stages.flatMap(stage => stage.additions);
  const room = stages[2];
  const tables = all.filter(item => item.kind === 'table');
  expect(tables).toHaveLength(5);
  expect(all.filter(item => item.kind === 'chair')).toHaveLength(20);
  for (const table of tables) {
    const index = all.indexOf(table);
    const places = points(all,index,table,room);
    expect(places).toHaveLength(4);
    for (const {x,y,guest} of places) {
      expect(guest).toBe(true);
      const chair = all.find(item => item.x === x && item.y === y)!;
      expect(chair.kind).toBe('chair');
      const turned = all.map(item => item === chair ? rotate(item) : item);
      expect(points(turned,index,table,room).filter(p => p.blocked)).toHaveLength(1);
    }
  }
});

test('the last two rows and columns accommodate a full table', () => {
  const table = {kind:'table' as const,x:10,y:10,angle:0};
  expect(conflict([],0,table,stages[2])).toBe('');
  expect(conflict([],0,{...table,y:11},stages[2])).toBe('За границей комнаты');
});

test('each expansion only furnishes new cells and leaves the existing footprint free for edits', () => {
  for (const [i,room] of stages.entries()) {
    const previous = stages[i-1];
    const items = stages.slice(0,i+1).flatMap(stage => stage.additions);
    expect(items.filter(item => item.kind === 'table')).toHaveLength(1+2*i);
    for (const item of room.additions) {
      if (previous) for (const [x,y] of cells(item)) {
        expect(x >= previous.columns || y >= previous.rows).toBe(true);
      }
    }
    items.forEach((item,index) => {
      expect(conflict(items,index,item,room)).toBe('');
      expect(points(items,index,item,room).every(p => !p.blocked)).toBe(true);
    });
  }
});

test('the entrance follows the lower-left edge and keeps its approach clear', () => {
  for (const [i,room] of stages.entries()) {
    const items = stages.slice(0,i+1).flatMap(stage => stage.additions);
    const door = entrance(room);
    expect(door).toEqual({ x:i ? 4 : 5, y:room.rows-1 });
    expect(items.flatMap(cells)).not.toContainEqual([door.x,door.y]);
    expect(conflict([],0,{kind:'table', x:4,y:room.rows-2,angle:0},room)).toBe('Здесь вход');
    expect(conflict([],0,{kind:'stool', x:5,y:room.rows-2,angle:0},room)).toBe('');
  }
});

test('the 8 × 7 room has a clear aisle and a vending machine against the kitchen wall', () => {
  expect(stages[0]).toMatchObject({columns:8,rows:7});
  expect(initial.find(item => item.kind === 'vending')).toMatchObject({x:7,y:0});
  expect(initial.flatMap(cells).every(([,y]) => y < 6)).toBe(true);
});

test('the checkout extends the left end of the bar and keeps the aisle clear', () => {
  const till = initial.find(item => item.kind === 'till')!;
  const bar = initial.find(item => item.kind === 'bar')!;
  expect(size(till)).toEqual([1,1]);
  expect(till).toMatchObject({x:bar.x-1, y:bar.y, angle:180});
  const fridge = initial.find(item => item.kind === 'komachi')!;
  expect(points(initial,initial.indexOf(fridge),fridge)[0]).toMatchObject({x:till.x,y:till.y-1});
  expect(specs[keyOf(till)].npcFacing).toEqual([0,1]);
  expect(points(initial,initial.indexOf(till),till)).toEqual([
    {x:till.x,y:till.y-1,guest:false,blocked:false}
  ]);
});
