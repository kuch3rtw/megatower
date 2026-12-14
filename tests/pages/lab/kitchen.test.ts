import { expect, test } from 'vitest';
import { project } from '../../../src/pages/lab/camera';
import { worktopBehind, kitchenAnchors, sinkOutlet, stoveState, stoveClip } from '../../../src/pages/lab/kitchen';
import { initial, rotate, stages, type Item } from '../../../src/pages/lab/layout';

test('marks only kitchen equipment, including both serving spots per counter', () => {
  expect(initial.flatMap(kitchenAnchors).map(a => a.id)).toEqual([
    'door', 'drawer', 'pot', 'basin', 'board', 'bowl',
    'serveLeft', 'serveRight', 'serveLeft', 'serveRight'
  ]);
});

test('the pot follows the work side on all four rotated stove sprites', () => {
  let stove: Item = { kind: 'stove', x: 2, y: 3, angle: 0 };
  for (const [x, y] of [[2.547, 3.519], [2.519, 4.453], [3.453, 3.481], [2.481, 3.547]]) {
    const [pot] = kitchenAnchors(stove);
    expect(pot.x).toBeCloseTo(x);
    expect(pot.y).toBeCloseTo(y);
    expect(pot.z).toBe(1.547);
    stove = rotate(stove);
  }
});

test('the two fridge handles share a face and project at different heights', () => {
  const [upper, lower] = kitchenAnchors({ kind: 'komachi', x: 2, y: 1, angle: 90 });
  expect(upper).toMatchObject({ x: 2.977, y: 1.5 });
  const pixel = (p: typeof upper) => project(stages[0], p.x, p.y, p.z);
  expect(pixel(upper)[0]).toBe(pixel(lower)[0]);
  expect(pixel(lower)[1] - pixel(upper)[1]).toBeCloseTo(46.09, 1);
});

test('spray stays aligned with the tap after moving and rotating the sink', () => {
  let sink: Item = { kind: 'sink', x: 1, y: 3, angle: 0 };
  for (const [x,y] of [[.632,.547],[.547,1.368],[1.368,.453],[.453,.632]]) {
    const outlet = sinkOutlet(sink);
    expect(outlet.x).toBeCloseTo(sink.x + x);
    expect(outlet.y).toBeCloseTo(sink.y + y);
    expect(outlet.z).toBeCloseTo(1.471);
    sink = { ...rotate(sink), x: sink.x + 1 };
  }
});

test('Ren stirs twice before lifting the noodles to take them to the bowl', () => {
  expect(stoveClip.slice(4,12)).toEqual([4,5,6,7,8,9,10,11]);
  expect(stoveClip.slice(12,20)).toEqual(stoveClip.slice(4,12));
  expect(stoveClip.slice(20)).toEqual([12,13,14,15,16,17,18,19,20,21,22,23]);
  for (const [frame,turn] of [[4,0],[12,1],[20,2],[27,2]]) {
    expect(stoveState(frame/stoveClip.length).turn).toBe(turn);
  }
});

test('the burner heats before boiling and cools to the original sprite', () => {
  expect(stoveState(.1)).toEqual({ heat: .5, steam: 0, turn: 0 });
  expect(stoveState(.5).steam).toBe(1);
  expect(stoveState(1)).toEqual({ heat: 0, steam: 0, turn: 2 });
});

test('the corner of a long worktop cannot mask a hand passing in front of it', () => {
  const board: Item = {kind:'prep', x:5, y:0, angle:180};
  // The board centre projects closer to the camera than this walking position.
  expect(worktopBehind(board,4.6,1.5)).toBe(true);
  expect(worktopBehind(board,5.4,-.5)).toBe(false);
  const turned = rotate(board);
  expect(worktopBehind(turned,6.5,-.4)).toBe(true);
  expect(worktopBehind(turned,4.5,.4)).toBe(false);
});
