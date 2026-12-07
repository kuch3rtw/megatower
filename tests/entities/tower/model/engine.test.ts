import {expect,test} from 'vitest';
import {
  generatorCapacity,
  improveGenerator,
  initial,
  build,
  buildFloor,
  moveShop,
  groupRooms,
  buildCorridor,
  expand,
  gameOnFloor,
  migrateBusinessZones,
  migrateRoomDoors,
  upgradeBusiness,
  saveFloorLayout
} from '../../../../src/entities/tower/model/engine';
import { earn } from '../../../../src/entities/tower/model/economy';
import { roomRoute, landFor } from '../../../../src/entities/tower/model/grid';
import { businessExpansion, CORRIDOR_COST, FLOOR_COST, LAND_COST } from '../../../../src/entities/tower/model/constants';
test('construction costs credits and rejects occupied cells',()=>{const g=build(initial(),3,2,1);expect(g.cash).toBe(170);expect(build(g,3,2,0)).toBe(g);});
test('service earns credits',()=>{const g=initial();expect(earn(g,g.shops[0]).cash).toBe(359);});

test('legacy doors survive migration on their own floor and are removed when a room moves', () => {
  const ground = build(initial(), 3, 2, 1);
  const saved = { ...ground, wallVersion: undefined, upperFloors: [{ shops: [ground.shops[0]], corridors: [], land: landFor(ground) }] };
  const migrated = migrateRoomDoors(saved);
  expect(migrated.roomDoors).toEqual([[{ x: 2, y: 2 }, { x: 3, y: 2 }]]);
  expect(gameOnFloor(migrated, 1).roomDoors).toEqual([]);
  expect(migrateRoomDoors(migrated)).toBe(migrated);
  const moved = moveShop(migrated, { x: 3, y: 2 }, { x: 2, y: 3 });
  expect(moved.roomDoors).toEqual([]);
});

test('adding a floor spends shared cash and keeps its construction separate from the ground floor', () => {
  const original = { ...initial(), generator: { x: 3, y: 3, level: 2 } };
  const tower = buildFloor(original);
  expect(tower.cash).toBe(original.cash - FLOOR_COST);
  expect(gameOnFloor(tower, 1).shops).toEqual([]);
  expect(landFor(gameOnFloor(tower, 1))).toEqual(landFor(original));
  const second = build(gameOnFloor(tower, 1), 2, 2, 0);
  const saved = saveFloorLayout(tower, 1, second);
  expect(saved.cash).toBe(tower.cash - 120);
  expect(saved.shops).toBe(original.shops);
  expect(gameOnFloor(saved, 1).shops).toEqual(second.shops);
  expect(buildFloor(saved)).toBe(saved);
});

test('moving an upgraded shop preserves its kind, level, order and the balance', () => {
  const game = build(initial(), 3, 2, 1);
  game.shops[1].level = 3;
  const moved = moveShop(game, { x: 3, y: 2 }, { x: 3, y: 3 });
  expect(moved.cash).toBe(game.cash);
  expect(moved.shops).toEqual([game.shops[0], { ...game.shops[1], x: 3, y: 3 }]);
  expect(game.shops[1]).toMatchObject({ x: 3, y: 2 });
});

test('moving rejects occupied, off-grid and missing cells', () => {
  const game = build(initial(), 3, 2, 1);
  const origin = { x: 2, y: 2 };
  expect(moveShop(game, origin, { x: 3, y: 2 })).toBe(game);
  expect(moveShop(game, origin, { x: 0, y: 2 })).toBe(game);
  expect(moveShop(game, origin, { x: 2.5, y: 4 })).toBe(game);
  expect(moveShop(game, { x: 1, y: 1 }, { x: 4, y: 4 })).toBe(game);
});

test('building starts from a neighboring slot and stops at the parcel boundary', () => {
  const game = initial();
  expect(build(game, 3, 3, 0)).toBe(game);
  expect(build(game, 2, 1, 0)).toBe(game);
  const expanded = build(game, 3, 2, 0);
  expect(build(expanded, 3, 3, 0)).toBe(expanded);
});

test('a corner expansion joins three rooms and keeps the fourth separate', () => {
  const start = initial();
  start.cash = 700;
  start.shops[0].level = businessExpansion.serviceUnlockLevel;
  const corner = build(build(start, 3, 2, 0), 2, 3, 0);
  const arcade = build(corner, 3, 3, 1);
  expect(groupRooms(arcade.shops).map(group => group.map(room => room.kind))).toEqual([[0, 0, 0], [1]]);
  const fourthRamen = build(corner, 3, 3, 0);
  expect(groupRooms(fourthRamen.shops).map(group => group.length)).toEqual([3, 1]);
  expect(arcade.shops[2].zone).toBe('service');
  expect(roomRoute(arcade.shops, arcade.shops[0], arcade.shops[3])).toEqual([arcade.shops[0], arcade.shops[1], arcade.shops[3]]);
});

test('opening land costs CR and requires a shared edge with the owned quarter', () => {
  const game = initial();
  expect(expand(game, { x: 1, y: 1 })).toBe(game);
  expect(expand(game, { x: 0, y: 2 })).toBe(game);
  const opened = expand(game, { x: 1, y: 2 });
  expect(opened.cash).toBe(game.cash - LAND_COST);
  expect(landFor(opened)).toHaveLength(5);
  expect(build(opened, 1, 2, 1).shops).toHaveLength(2);
});

test('the corridor connects rooms for routing without joining their businesses', () => {
  const game = { ...expand(initial(), { x: 4, y: 2 }), cash: 700 };
  const mid = { x: 3, y: 2 };
  const corridor = buildCorridor(game, mid);
  expect(corridor.cash).toBe(700 - CORRIDOR_COST);
  expect(build(corridor, mid.x, mid.y, 0)).toBe(corridor);
  const completed = build(corridor, 4, 2, 0);
  const [start, end] = completed.shops;
  expect(groupRooms(completed.shops)).toHaveLength(2);
  expect(roomRoute([...completed.shops, ...(completed.corridors ?? [])], start, end)).toEqual([start, mid, end]);
});

test('migration locks in a former three-room layout and preserves its furniture order', () => {
  const oldest = { x: 2, y: 2, kind: 0, level: 1 };
  const detached = { x: 4, y: 2, kind: 0, level: 1, counterPlacement: { column: 0, row: 1, rotated: false } };
  const bridge = { x: 3, y: 2, kind: 0, level: 2 };
  const prior = { ...initial(), shops: [oldest, detached, bridge] };
  const saved = migrateBusinessZones(prior);
  expect(groupRooms(saved.shops)[0].map(room => room.x)).toEqual([2, 3, 4]);
  expect(groupRooms(saved.shops)[0].map(room => room.zone)).toEqual(['common', 'common', 'legacy']);
  expect(saved.shops[1].counterPlacement).toEqual(detached.counterPlacement);
  expect(migrateBusinessZones(saved).shops).toBe(saved.shops);
});

test('upgrading any room raises the entire business once using its highest existing level', () => {
  const start = { ...initial(), cash: 1000 };
  const shared = build(start, 3, 2, 0);
  const unlocked = upgradeBusiness(shared, shared.shops[1])!;
  const service = build(unlocked, 2, 3, 0);
  expect(service.shops[2].level).toBe(2);

  const other = build(service, 3, 3, 1);
  const uneven = { ...other, shops: other.shops.map((room, index) => index === 1 ? { ...room, level: 3 } : room) };
  const upgraded = upgradeBusiness(uneven, uneven.shops[2])!;
  expect(upgraded.cash).toBe(uneven.cash - 300);
  expect(upgraded.shops.map(room => room.level)).toEqual([4, 4, 4, 1]);
  expect(upgraded.shops[3]).toBe(uneven.shops[3]);
  expect(upgradeBusiness({ ...uneven, cash: 299 }, uneven.shops[0])).toBeNull();
});

test('one generator gates extra floors and keeps legacy construction intact', () => {
  const started = { ...initial(), cash: 1000 };
  expect(buildFloor(started)).toBe(started);
  const powered = improveGenerator(started);
  expect(generatorCapacity(powered)).toBe(1);
  expect(buildFloor(powered)).toBe(powered);
  const upgraded = improveGenerator(powered);
  expect(upgraded.generator).toEqual({ ...powered.generator, level: 2 });
  const tower = buildFloor(upgraded);
  expect(tower.upperFloors).toHaveLength(1);
  expect(buildFloor(tower)).toBe(tower);
  expect(gameOnFloor(tower, 1).generator).toBeUndefined();
  expect(saveFloorLayout(tower, 1, gameOnFloor(tower, 1)).generator).toEqual(upgraded.generator);

  const legacy = { ...tower, generator: undefined };
  expect(generatorCapacity(legacy)).toBe(2);
  expect(buildFloor(legacy)).toBe(legacy);
  const installed = improveGenerator(legacy);
  expect(generatorCapacity(installed)).toBe(2);
  expect(installed.upperFloors).toBe(legacy.upperFloors);
  const location = installed.generator!;
  expect(build(installed, location.x, location.y, 0)).toBe(installed);
});
