import { expect, test } from 'vitest';
import { gameOnFloor, groupRooms, initial, moveShop, saveFloorLayout } from '../../../../src/entities/tower/model/engine';
import { projectWallEdit } from '../../../../src/entities/tower/model/architecture';
import { roomEdgeKey, roomEdges } from '../../../../src/entities/tower/model/room-edges';
import { campaignVisitorPlan } from '../../../../src/entities/tower/model/visitor-routes';

const arcade = { x: 3, y: 2, kind: 1, level: 1 };
const start = initial();
const ramen = start.shops[0];
const edge = roomEdgeKey(ramen, arcade);
const game = { ...start, shops: [ramen, arcade], corridors: [{ x: 2, y: 3 }, { x: 3, y: 3 }] };

test('a saved wall edit can open a direct entrance and restore the partition without merging businesses', () => {
  const opened = projectWallEdit(game, edge, 'door', true)!;
  expect(opened.roomWalls?.[edge]).toBe('door');
  const hydrated = JSON.parse(JSON.stringify(opened)) as typeof opened;
  expect(roomEdges(hydrated).get(edge)?.opening).toBeDefined();
  const unlocked = campaignVisitorPlan({ ...opened, corridors: [] })!;
  expect(new Set(unlocked.visits.map(({ shop }) => shop.kind))).toEqual(new Set([0, 1]));
  const closed = projectWallEdit(hydrated, edge, 'wall', true)!;
  expect(roomEdges(closed).get(edge)?.opening).toBeUndefined();
  expect(groupRooms(closed.shops)).toHaveLength(2);
  const removed = projectWallEdit(closed, edge, 'remove', true)!;
  expect(roomEdges(removed).get(edge)?.open).toBe(true);
  expect(groupRooms(removed.shops)).toHaveLength(2);
});

test('rejects a second street entrance and a closure that blocks a required public route', () => {
  expect(projectWallEdit(game, roomEdgeKey(ramen, { x: 1, y: 2 }), 'door', true)).toBeNull();
  expect(projectWallEdit(game, roomEdgeKey(arcade, { x: 3, y: 3 }), 'wall', true)).toBeNull();
  expect(game).not.toHaveProperty('roomWalls');
});

test('room movement clears incident overrides and upper-floor overrides stay on their floor', () => {
  const opened = projectWallEdit(game, edge, 'door', true)!;
  expect(moveShop({ ...opened, corridors: [] }, arcade, { x: 3, y: 3 }).roomWalls).toEqual({});
  const tower = { ...game, upperFloors: [{ land: start.land ?? [], shops: game.shops, corridors: game.corridors }] };
  const saved = saveFloorLayout(tower, 1, opened);
  expect(saved.roomWalls).toBeUndefined();
  expect(gameOnFloor(saved, 1).roomWalls).toEqual({ [edge]: 'door' });
});

test('rejects a doorway covered by furniture along the whole opening', () => {
  const blockedArcade = { ...arcade, transferredFurniture: {
    cabinet: { name: 'shelf' as const, base: [0, 0, 1, 5] as const, baseStops: [],
      placement: { column: 0, row: 0, rotated: false } }
  } };
  expect(projectWallEdit({ ...game, shops: [ramen, blockedArcade] }, edge, 'door', false)).toBeNull();
});
