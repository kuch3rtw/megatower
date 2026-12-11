import { expect, test } from 'vitest';
import { initial, cells, conflict, rotate, points, size, specs, keyOf } from '../../../src/pages/lab/layout';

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
  expect(conflict(initial,4,{...bar,x:6})).toBe('За границей комнаты');
  expect(conflict(initial,4,{...bar,y:-1})).toBe('За границей комнаты');
  expect(conflict(initial,4,{...rotate(bar),y:5})).toBe('За границей комнаты');
  expect(points(initial,0,rotate(initial[0]))[0].blocked).toBe(true);
});
