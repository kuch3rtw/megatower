import { expect, it } from 'vitest';
import {
  boundaryDistance,
  clear,
  firstCell,
  fixed,
  Game,
  pt,
  type Point,
} from '../../../src/pages/shift/game';
import { project } from '../../../src/pages/shift/projection';
import { doorwayStep, hitsCase, readerPost, vaultFloor, vaultProp } from '../../../src/pages/shift/vaultTap';

function projection(scale: number) {
  return (p: Point, z = 0) => {
    const { u, v } = project({ ...p, z });
    return pt(40 + u * scale, 80 + v * scale);
  };
}

const scales = [0.187, 0.238, 0.44, 0.56];

it.each(scales)('keeps all 21 vault cells reachable around K-17 at scale %f', (scale) => {
  const screen = projection(scale);
  const g = new Game();
  g.started = true;
  const cells: Point[] = [];
  for (let x = firstCell; x <= 3; x++)
    for (let y = firstCell; y <= 2; y++) if (clear(g, pt(x, y))) cells.push(pt(x, y));
  expect(cells).toHaveLength(21);
  for (const pos of [pt(2, 3), pt(2, 2)]) {
    g.pos = pos;
    g.open = pos.y === 3;
    for (const cell of cells) {
      expect(vaultFloor(g, cell)).toBe(true);
      // The centre of (-1,-2) is behind the lower clasp. Tap beside it.
      const p = screen(cell.x === -1 && cell.y === -2 ? pt(-1.2, -1.59) : cell);
      const tap = pt(Math.round(p.x), Math.round(p.y));
      expect(hitsCase(g, tap, screen, scale)).toBe(false);
      expect(vaultProp(g, tap, screen, scale)).toBeUndefined();
      expect(doorwayStep(g, cell, tap, screen, scale, false)).toBeUndefined();
      expect(g.go(cell)).toBe(true);
      expect(g.route.at(-1) ?? g.pos).toEqual(cell);
      expect(g.open).toBe(pos.y === 3);
    }
    expect(vaultProp(g, screen(fixed.rail, 1.07), screen, scale)).toBe('rail');
  }
});

it.each(scales)('picks the lid, handle and lower corners of K-17 over the floor at scale %f', (scale) => {
  const screen = projection(scale);
  const g = new Game();
  g.started = true;
  g.pos = pt(3, 1);
  const base = screen(fixed.case);
  for (const [x, y] of [
    [-13, -211],
    [-72, -181],
    [72, -168],
    [0, -151],
    [-56, -114],
    [70, -118],
    [50, -116],
    [12, -82],
  ]) {
    const tap = pt(Math.round(base.x + x * scale), Math.round(base.y + y * scale));
    expect(hitsCase(g, tap, screen, scale)).toBe(true);
  }
  const behind = screen(pt(-1, -2));
  expect(hitsCase(g, behind, screen, scale)).toBe(true);
  g.parcel = { kind: 'ren' };
  expect(hitsCase(g, behind, screen, scale)).toBe(false);
  g.parcel = { kind: 'floor', p: pt(2, 1) };
  expect(hitsCase(g, screen(pt(2, 1), 0.39), screen, scale)).toBe(true);
  expect(hitsCase(g, screen(pt(2, 1), -0.2), screen, scale)).toBe(true);
  expect(hitsCase(g, screen(pt(1, 0)), screen, scale)).toBe(false);
});

it('keeps the posts and opening free of door actions except for card authorization', () => {
  const screen = projection(0.2);
  const g = new Game();
  g.started = true;
  g.pos = pt(2, 3);
  const reader = screen(readerPost, 1.55);
  expect(vaultFloor(g, pt(2, 2))).toBe(false);
  expect(vaultProp(g, reader, screen, 0.2)).toBeUndefined();
  g.open = true;
  expect(vaultProp(g, reader, screen, 0.2)).toBeUndefined();
  expect(vaultProp(g, screen(fixed.door, 1.78), screen, 0.2)).toBeUndefined();
  g.hasCard = true;
  expect(vaultProp(g, reader, screen, 0.2)).toBeUndefined();
  g.open = false;
  expect(vaultProp(g, reader, screen, 0.2)).toBe('door');
  expect(vaultProp(g, screen(pt(1, 1)), screen, 0.2)).toBeUndefined();
});

it('aligns the navigable rear recess with its walls and leaves the sensors armed', () => {
  const g = new Game();
  g.started = true;
  g.pos = pt(0, -2);
  expect(g.go(pt(0, -3))).toBe(true);
  expect(g.route).toEqual([pt(0, -3)]);
  expect(boundaryDistance(g.pos, 0, -1)).toBe(1.5);
  for (const side of [-1, 1]) {
    expect(clear(g, pt(side, -3))).toBe(true);
    expect(clear(g, pt(2 * side, -3))).toBe(false);
    expect(boundaryDistance(pt(0, -3), side, 0)).toBe(1.5);
  }
  g.tick(1 / 60);
  expect(g.alarm).toBe(true);
});

it('crosses the open sill from the current side or the last planned stop', () => {
  const g = new Game();
  g.started = g.open = true;
  g.pos = pt(2, 3);
  const screen = projection(0.24);
  const step = (paused: boolean) => doorwayStep(g, pt(2, 3), screen(fixed.door), screen, 0.24, paused);
  expect(step(false)).toEqual(pt(2, 2));
  expect(doorwayStep(g, pt(0, 1), screen(fixed.door, 1.55), screen, 0.24, false)).toEqual(pt(2, 2));
  g.go(pt(2, 1));
  expect(step(true)).toEqual(pt(2, 3));
  g.pos = pt(2, 2);
  expect(step(false)).toEqual(pt(2, 3));
  g.open = false;
  expect(step(false)).toBeUndefined();
});
