import { expect, test } from 'vitest';
import { initial, sandboxGame, styleBusiness } from '../../../../src/entities/tower/model/engine';
import type { Game } from '../../../../src/entities/tower/model/types';
import { roomFurniture } from '../../../../src/entities/tower/model/room-grid';
import { campaignVisitorPlan } from '../../../../src/entities/tower/model/visitor-routes';

test('business styling survives serialization and preserves furniture, routes and the neighboring business', () => {
  const game = sandboxGame();
  const style = { finish: 'industrial', lighting: 'cool', sign: true, decor: true } as const;
  const edited = styleBusiness(game, game.shops[0], style);
  const loaded = JSON.parse(JSON.stringify(edited)) as Game;
  expect(loaded.shops.slice(0, 3).map(shop => shop.style)).toEqual([style, style, style]);
  expect(edited.shops[3]).toBe(game.shops[3]);
  expect(roomFurniture(loaded.shops[1], 1)).toEqual(roomFurniture(game.shops[1], 1));
  expect(campaignVisitorPlan(loaded)?.visits.map(visit => visit.path))
    .toEqual(campaignVisitorPlan(game)?.visits.map(visit => visit.path));
  expect(styleBusiness(initial(), { x: 8, y: 8 }, style).shops[0].style).toBeUndefined();
});
