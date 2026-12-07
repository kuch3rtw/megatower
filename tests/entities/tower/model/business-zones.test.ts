import { expect, test } from 'vitest';
import { build, expand, groupRooms, initial } from '../../../../src/entities/tower/model/engine';
import { businessExpansion } from '../../../../src/entities/tower/model/constants';
import { projectWallEdit } from '../../../../src/entities/tower/model/architecture';
import { roomEdgeKey, roomEdges } from '../../../../src/entities/tower/model/room-edges';
import { campaignVisitorPlan, preservesPublicAccess } from '../../../../src/entities/tower/model/visitor-routes';

test.each([{ x: 2, y: 3 }, { x: 4, y: 2 }])('adds a separate service area at $x,$y', target => {
  const start = { ...initial(), cash: 900 };
  const withLand = target.x === 4 ? expand(start, target) : start;
  const shared = build(withLand, 3, 2, 0);
  expect(build(shared, target.x, target.y, 0)).toBe(shared);
  const upgraded = { ...shared, shops: shared.shops.map((shop, index) => index ? shop : {
    ...shop, level: businessExpansion.serviceUnlockLevel
  }) };
  const completed = build(upgraded, target.x, target.y, 0);
  const [first, second, service] = completed.shops;
  expect(groupRooms(completed.shops)).toEqual([[first, second, service]]);
  expect(roomEdges(completed).get(roomEdgeKey(first, second))?.open).toBe(true);
  const connection = roomEdgeKey(target.x === 4 ? second : first, service);
  const wall = roomEdges(completed).get(connection);
  expect(wall?.opening).toBeDefined();
  expect(wall?.open).toBe(false);
  expect(projectWallEdit(completed, connection, 'remove', true)).toBeNull();
  expect(preservesPublicAccess(upgraded, completed)).toBe(true);
  expect(campaignVisitorPlan(completed)?.reachableRooms.has(`${service.x}:${service.y}`)).toBe(true);
});
