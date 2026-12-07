import { expect, test } from 'vitest';
import {
  canFitFurniture,
  corridorFurniture,
  floorCells,
  interiors,
  placedFootprint,
  roomFurniture,
  roomWorld,
  wallLevels,
  type Footprint,
  roomEdgeKey,
  roomEdges,
  roomWallHeight
} from '../../../../../src/entities/tower';
import { footprintCorners, roomPoint, wallPoint } from '../../../../../src/pages/tower/ui/scene/room-projection';
import { groundAt, iso } from '../../../../../src/pages/tower/ui/scene/scene-art';
import { interiorSpriteFit, interiorFrames, interiorSpritePlacement, type Furniture } from '../../../../../src/pages/tower/ui/scene/interior-sprites';
import { towerPreviewStructure } from '../../../../../src/pages/tower/ui/scene/venues';

const room = { x: 2, y: 3 };

test('both floor axes use the same exact 2:1 projection', () => {
  const origin = roomPoint(room, 0, 0);
  for (const point of [roomPoint(room, 1, 0), roomPoint(room, 0, 1)]) {
    expect(Math.abs(point.x - origin.x)).toBeCloseTo((point.y - origin.y) * 2, 9);
    const world = groundAt({ x: point.x, y: point.y + roomWorld(room, 0, 0).z });
    expect(world.x + world.y).toBeCloseTo(room.x + room.y - 1 + 1 / floorCells, 9);
  }
});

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

test('an L-shaped venue has open shared edges and a single closed partition with a different business', () => {
  const corner = { x: 1, y: 1, kind: 0, level: 1 };
  const right = { ...corner, x: 2 };
  const down = { ...corner, y: 2 };
  const separate = { ...corner, x: 2, y: 2, kind: 1 };
  const shops = [corner, right, down, separate];
  const edges = roomEdges({ shops });
  expect(roomEdgeKey(right, separate)).toBe(roomEdgeKey(separate, right));
  expect(edges.size).toBe(12);
  expect(edges.get(roomEdgeKey(corner, right))?.open).toBe(true);
  expect(edges.get(roomEdgeKey(corner, down))?.open).toBe(true);
  expect(edges.get(roomEdgeKey(right, separate))).toMatchObject({ open: false, owner: separate, positive: separate, negative: right });
  expect(edges.get(roomEdgeKey(right, separate))?.opening).toBeUndefined();
  expect(roomEdges({ shops, roomDoors: [[right, separate]] }).get(roomEdgeKey(right, separate))?.opening).toBeDefined();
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
  const normal = interiorSpritePlacement(frame, room, footprint);
  const turnedFootprint = placedFootprint(footprint, { column: 0, row: 0, rotated: true });
  const turned = interiorSpritePlacement(frame, room, turnedFootprint, true);
  expect(turned.width).toBeCloseTo(normal.width, 9);
  expect(turned.height).toBeCloseTo(normal.height, 9);
  expect(turned.ground[2]).toBeCloseTo(normal.ground[3], 9);
  expect(turned.ground[3]).toBeCloseTo(normal.ground[2], 9);
  expect(footprintCorners(room, turnedFootprint)).toEqual([
    roomPoint(room, 0, 0), roomPoint(room, footprint[3], 0),
    roomPoint(room, footprint[3], footprint[2]), roomPoint(room, 0, footprint[2])
  ]);
  for (const [index, foot] of turned.feet.entries()) {
    expect(foot.x - turned.point.x).toBeCloseTo(normal.point.x - normal.feet[index].x, 9);
    expect(foot.y - turned.point.y).toBeCloseTo(normal.feet[index].y - normal.point.y, 9);
    const world = groundAt({ x: foot.x, y: foot.y + roomWorld(room, 0, 0).z });
    const min = roomWorld(room, 0, 0);
    const max = roomWorld(room, turnedFootprint[2], turnedFootprint[3]);
    expect(world.x).toBeGreaterThanOrEqual(min.x - 1e-9);
    expect(world.y).toBeGreaterThanOrEqual(min.y - 1e-9);
    expect(world.x).toBeLessThanOrEqual(max.x + 1e-9);
    expect(world.y).toBeLessThanOrEqual(max.y + 1e-9);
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

test('only exterior rear walls retain the full height', () => {
  const ramen = { x: 2, y: 2, kind: 0, level: 1 };
  const arcade = { x: 3, y: 2, kind: 1, level: 1 };
  const edges = roomEdges({ shops: [ramen, arcade] });
  const partition = edges.get(roomEdgeKey(ramen, arcade))!;
  const back = edges.get(roomEdgeKey(ramen, { x: 1, y: 2 }))!;
  const frontage = edges.get(roomEdgeKey(ramen, { x: 2, y: 3 }))!;
  expect(roomWallHeight(partition)).toBe(roomWallHeight(frontage));
  expect(roomWallHeight(back)).toBeGreaterThan(roomWallHeight(partition));
  expect(partition.open).toBe(false);
});
