import { expect, test } from 'vitest';
import { build, initial, sandboxGame, type Game } from '../game/engine';
import { furnitureOffers } from '../game/furniture-products';
import { projectFurniturePurchase, projectFurnitureSale } from './furniture-catalog';
import { roomFurniture } from './room-grid';
import { campaignVisitorPlan } from './visitor-routes';

const place = (column: number, row: number) => ({ column, row, rotated: false });

test('buys and sells a persistent instance with one debit and one refund', () => {
  const game = initial();
  const bought = projectFurniturePurchase(game, game.shops[0], 'planter', place(4, 4))!;
  expect(bought.cash).toBe(325);
  const loaded = JSON.parse(JSON.stringify(bought)) as Game;
  const [id] = Object.keys(loaded.shops[0].transferredFurniture!);
  expect(loaded.shops[0].transferredFurniture?.[id]?.placement).toEqual(place(4, 4));
  const sold = projectFurnitureSale(loaded, loaded.shops[0], id)!;
  expect(sold.cash).toBe(337);
  expect(projectFurnitureSale(sold, sold.shops[0], id)).toBeNull();
  expect(game.cash).toBe(350);
});

test('rejects overlaps, unaffordable purchases and excess furniture', () => {
  const game = sandboxGame();
  const room = game.shops[0];
  expect(projectFurniturePurchase(game, room, 'planter', place(0, 1))).toBeNull();
  expect(projectFurniturePurchase({ ...game, cash: 0 }, room, 'planter', place(4, 4))).toBeNull();
  const bought = projectFurniturePurchase(game, room, 'planter', place(4, 4))!;
  const second = projectFurniturePurchase(bought, room, 'planter', place(4, 0))!;
  const third = projectFurniturePurchase(second, room, 'planter', place(0, 4))!;
  expect(projectFurniturePurchase(third, room, 'planter', place(0, 0))).toBeNull();
  expect(furnitureOffers({ ...room, zone: 'service' }).map(offer => offer.name)).toEqual(['shelf', 'planter']);
});

test('an unfinished arcade starts empty and a machine creates its first visitor slot', () => {
  const arcade = { x: 2, y: 2 };
  const blank = build({ ...initial(), shops: [] }, arcade.x, arcade.y, 1);
  expect(roomFurniture(blank.shops[0], 0)).toEqual([]);
  expect(campaignVisitorPlan(blank)?.visits).toHaveLength(0);
  const furnished = projectFurniturePurchase(blank, arcade, 'cyanCabinet', place(1, 0))!;
  expect(campaignVisitorPlan(furnished)?.visits).toHaveLength(1);
});
