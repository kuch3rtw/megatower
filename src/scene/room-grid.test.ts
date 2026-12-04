import { expect, test } from 'vitest';
import { canFitFurniture, corridorFurniture, floorCells, interiors, roomFurniture, roomPoint, roomWallMode, roomWorld, wallLevels, wallPoint, type Footprint } from './room-grid';
import { iso } from './scene-art';
import { interiorSpriteFit, interiorFrames, type Furniture } from './interior-sprites';
import { towerPreviewStructure } from './venues';

const room = { x: 2, y: 3 };

test('only occupied upper cells add supports to empty lower cells', () => {
  const cell = { x: 4, y: 3 };
  const [ground] = towerPreviewStructure(1, new Map());
  expect(ground).not.toContainEqual({ ...cell, kind: 'support' });
  const [supportedGround, upper] = towerPreviewStructure(1, new Map([[1, [cell]]]));
  expect(supportedGround).toContainEqual({ ...cell, kind: 'support' });
  expect(upper).toContainEqual({ ...cell, kind: 'fixture' });
  expect(supportedGround).not.toContainEqual({ x: 2, y: 3, kind: 'support' });
});

test('furniture can touch another footprint but cannot overlap it or leave the room', () => {
  const obstacles = roomFurniture({ kind: 0 }, 1).map(item => item.footprint);
  expect(canFitFurniture([0, 0, 2, 1], obstacles)).toBe(true);
  expect(canFitFurniture([0, 0, 2, 3], obstacles)).toBe(false);
  expect(canFitFurniture([3, 0, 3, 2], [])).toBe(false);
});

test('an L-shaped venue opens shared walls and keeps doorways to a separate room', () => {
  const corner = { x: 1, y: 1 };
  const right = { x: 2, y: 1 };
  const down = { x: 1, y: 2 };
  const separate = { x: 2, y: 2 };
  const group = [corner, right, down];
  const rooms = [...group, separate];
  expect(roomWallMode(right, 'y', group, rooms)).toBe('open');
  expect(roomWallMode(down, 'x', group, rooms)).toBe('open');
  expect(roomWallMode(separate, 'x', [separate], rooms)).toBe('door');
  expect(roomWallMode(separate, 'y', [separate], rooms)).toBe('door');
  expect(roomWallMode(corner, 'x', group, rooms)).toBe('full');
  expect(roomWallMode(corner, 'y', group, rooms)).toBe('full');
});

test.each([
  [{ x: 2, y: 2 }, 0.5],
  [{ x: 2, y: 3 }, 4.5]
] as const)('a corridor planter in %j is centered within its floor cell', (cell, center) => {
  const [column, row, width, depth] = corridorFurniture(cell, []).planter;
  expect(column + width / 2).toBeCloseTo(center);
  expect(row + depth / 2).toBeCloseTo(center);
});

test('five interior cells cover exactly one city tile and align with the next room', () => {
  expect(roomPoint(room, 0, 0)).toEqual(iso(1.5, 2.5, 3));
  expect(roomPoint(room, floorCells, floorCells)).toEqual(iso(2.5, 3.5, 3));
  expect(roomPoint(room, floorCells, 2)).toEqual(roomPoint({ x: 3, y: 3 }, 0, 2));
  expect(roomPoint(room, 2, floorCells)).toEqual(roomPoint({ x: 2, y: 4 }, 2, 0));
});

test.each([
  ['booth', interiors.booths[0]],
  ['communal', interiors.communal.furnished],
  ['counter', interiors.kitchen.furnished],
  ['cyanCabinet', interiors.arcade.cabinets[0]],
  ['pinkCabinet', interiors.arcade.cabinets[1]],
  ['dance', interiors.arcade.stage],
  ['display', interiors.market.display],
  ['shelf', interiors.market.shelf],
  ['planter', interiors.market.planter]
] as const)('the %s illustration fits its floor cells without changing proportions', (name: Furniture, footprint: Footprint) => {
  const frame = interiorFrames[name];
  const { width, height, originX, originY, groundWidth, groundDepth } = interiorSpriteFit(frame, footprint);
  expect(width / height).toBeCloseTo(frame.crop[2] / frame.crop[3]);
  const heightFill = frame.maxHeight === undefined ? 0 : height / frame.maxHeight;
  expect(Math.max(groundWidth / footprint[2], groundDepth / footprint[3], heightFill)).toBeCloseTo(1, 9);
  const origin = roomPoint(room, 0, 0);
  const right = roomPoint(room, 1, 0);
  const down = roomPoint(room, 0, 1);
  const ax = right.x - origin.x;
  const ay = right.y - origin.y;
  const bx = down.x - origin.x;
  const by = down.y - origin.y;
  const determinant = ax * by - ay * bx;
  for (const [x, y] of frame.feet) {
    const pointX = ((x - frame.crop[0]) / frame.crop[2] - originX) * width;
    const pointY = ((y - frame.crop[1]) / frame.crop[3] - originY) * height;
    expect(Math.abs((by * pointX - bx * pointY) / determinant)).toBeLessThanOrEqual(footprint[2] / 2 + 1e-9);
    expect(Math.abs((ax * pointY - ay * pointX) / determinant)).toBeLessThanOrEqual(footprint[3] / 2 + 1e-9);
  }
});

test('wall nodes rise straight from the matching floor grid on both axes', () => {
  for (const axis of ['x', 'y'] as const) {
    const floor = wallPoint(room, axis, 3, 0);
    const middle = wallPoint(room, axis, 3, 1);
    const top = wallPoint(room, axis, 3, wallLevels);
    expect(middle.x).toBe(floor.x);
    expect(top.x).toBe(floor.x);
    expect(floor.y - middle.y).toBeCloseTo(middle.y - top.y);
    expect(roomWorld(room, 0, 0, wallLevels).z).toBe(29);
  }
});

test('furniture footprints begin and end at floor nodes inside their room', () => {
  const footprints: Footprint[] = [
    interiors.kitchen.range, interiors.kitchen.counter, ...interiors.kitchen.seats,
    interiors.kitchen.furnished, ...interiors.booths, interiors.boothPlanter,
    interiors.communal.table, interiors.communal.furnished, interiors.communal.planter,
    ...interiors.arcade.cabinets, interiors.arcade.stage,
    interiors.market.shelf, interiors.market.display, interiors.market.planter
  ];
  for (const [u, v, w, d] of footprints) {
    expect([u, v, u + w, v + d].every(n => Number.isInteger(n) && n >= 0 && n <= floorCells)).toBe(true);
    expect(w).toBeGreaterThan(0);
    expect(d).toBeGreaterThan(0);
  }
});
