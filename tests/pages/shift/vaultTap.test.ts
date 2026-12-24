import { expect, it } from 'vitest';
import {
  boundaryDistance,
  clear,
  firstCell,
  fixed,
  Game,
  pt,
  type Point,
} from '../../../src/entities/shift';
import { project } from '../../../src/pages/shift/projection';
import { bayReader, doorwayStep, hitsCase, hitsReader, hitsVaultLeaf, hitsReceivingLeaf, vaultReader, vaultFloor, vaultProp } from '../../../src/pages/shift/vaultTap';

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
    g.player.pos = pos;
    g.vault.open = pos.y === 3;
    for (const cell of cells) {
      expect(vaultFloor(g, cell)).toBe(true);
      // The centre of (-1,-2) is behind the lower clasp. Tap beside it.
      // The reader covers the centre of (1, 1) at overview scale.
      const p = screen(cell.x === -1 && cell.y === -2 ? pt(-1.2, -1.59) :
        cell.x === 1 && cell.y === 1 ? pt(1.38, 1.38) : cell);
      const tap = pt(Math.round(p.x), Math.round(p.y));
      expect(hitsCase(g, tap, screen, scale)).toBe(false);
      expect(vaultProp(g, tap, screen, scale)).toBeUndefined();
      expect(doorwayStep(g, cell, tap, screen, scale, false)).toBeUndefined();
      expect(g.player.go(cell)).toBe(true);
      expect(g.player.route.at(-1) ?? g.player.pos).toEqual(cell);
      expect(g.vault.open).toBe(pos.y === 3);
    }
    expect(vaultProp(g, screen(fixed.rail, 1.07), screen, scale)).toBe('rail');
  }
});

it.each(scales)('picks the lid, handle and lower corners of K-17 over the floor at scale %f', (scale) => {
  const screen = projection(scale);
  const g = new Game();
  g.started = true;
  g.player.pos = pt(3, 1);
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
  g.cargo.parcel = { kind: 'ren' };
  expect(hitsCase(g, behind, screen, scale)).toBe(false);
  g.cargo.parcel = { kind: 'floor', p: pt(2, 1) };
  expect(hitsCase(g, screen(pt(2, 1), 0.39), screen, scale)).toBe(true);
  expect(hitsCase(g, screen(pt(2, 1), -0.2), screen, scale)).toBe(true);
  expect(hitsCase(g, screen(pt(1, 0)), screen, scale)).toBe(false);
});

it.each([.159, ...scales])('keeps the fixed reader separate from the shutter at %f', scale => {
  const screen = projection(scale);
  const g = new Game();
  g.started = true;
  g.player.pos = pt(2, 3);
  const reader = vaultReader(screen, scale);
  expect(vaultFloor(g, pt(2, 2))).toBe(false);
  for (const open of [false, true]) {
    g.vault.open = open;
    g.vault.hasCard = open;
    expect(vaultProp(g, reader, screen, scale)).toBe('door');
    expect(vaultProp(g, screen(open ? pt(.82, 2.78) : fixed.door, 1.45), screen, scale)).toBeUndefined();
    expect(vaultProp(g, screen(fixed.door), screen, scale)).toBeUndefined();
  }
  g.vault.open = false;
  expect(vaultProp(g, reader, screen, scale)).toBe('door');
  const ten = screen(pt(6, .5), 1.2);
  const panel = bayReader(ten, scale);
  expect(hitsReader(panel, panel, scale)).toBe(true);
  expect(hitsReader(ten, panel, scale)).toBe(false);
});

it('aligns the navigable rear recess with its walls and leaves the sensors armed', () => {
  const g = new Game();
  g.started = true;
  g.player.pos = pt(0, -2);
  expect(g.player.go(pt(0, -3))).toBe(true);
  expect(g.player.route).toEqual([pt(0, -3)]);
  expect(boundaryDistance(g.player.pos, 0, -1)).toBe(1.5);
  for (const side of [-1, 1]) {
    expect(clear(g, pt(side, -3))).toBe(true);
    expect(clear(g, pt(2 * side, -3))).toBe(false);
    expect(boundaryDistance(pt(0, -3), side, 0)).toBe(1.5);
  }
  g.tick(1 / 60);
  expect(g.security.alarm).toBe(true);
});

it('crosses the open sill from the current side or the last planned stop', () => {
  const g = new Game();
  g.started = g.vault.open = true;
  g.player.pos = pt(2, 3);
  const screen = projection(0.24);
  const step = (paused: boolean) => doorwayStep(g, pt(2, 3), screen(fixed.door), screen, 0.24, paused);
  expect(step(false)).toEqual(pt(2, 2));
  expect(doorwayStep(g, pt(0, 1), screen(fixed.door, 1.55), screen, 0.24, false)).toEqual(pt(2, 2));
  g.player.go(pt(2, 1));
  expect(step(true)).toEqual(pt(2, 3));
  g.player.pos = pt(2, 2);
  expect(step(false)).toEqual(pt(2, 3));
  g.vault.open = false;
  expect(step(false)).toBeUndefined();
});

it.each([.179, .258, .52])('selects the closed shutter and releases the whole opening at %f', scale => {
  const g = new Game();
  g.start();
  const screen = projection(scale);
  for (const x of [1.48, 2, 2.52]) {
    for (const z of [.22, 1, 1.8, 2.3])
      expect(hitsVaultLeaf(g, screen(pt(x, 2.665), z), screen, scale)).toBe(true);
  }
  expect(hitsVaultLeaf(g, screen(pt(2, 3)), screen, scale)).toBe(false);
  g.vault.setVaultDoor(true);
  expect(hitsVaultLeaf(g, screen(fixed.door, 1), screen, scale)).toBe(false);
  g.time += 1;
  expect(hitsVaultLeaf(g, screen(pt(.82, 2.78), 1), screen, scale)).toBe(false);
  g.vault.setVaultDoor(false);
  expect(hitsVaultLeaf(g, screen(fixed.door, 1), screen, scale)).toBe(false);
  g.time += 1;
  expect(hitsVaultLeaf(g, screen(fixed.door, 1), screen, scale)).toBe(true);
  const ten = screen(pt(6, .5), 1.2);
  expect(hitsReceivingLeaf(ten, ten, scale)).toBe(true);
  expect(hitsReceivingLeaf(pt(ten.x + 55 * scale, ten.y), ten, scale)).toBe(false);
});
