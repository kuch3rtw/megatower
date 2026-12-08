import { catalog } from './constants';
import { furnitureDefinition } from './furniture-definitions';
import type { FurnitureSprite, Game, Shop } from './types';

export function servicePayment(shop: Shop, equipment?: FurnitureSprite) {
  return catalog[shop.kind].price + (equipment ? furnitureDefinition(equipment)?.serviceBonus ?? 0 : 0);
}

export function earn(g: Game, shop: Shop, equipment?: FurnitureSprite): Game {
  return { ...g, cash: g.cash + servicePayment(shop, equipment), served: g.served + 1 };
}
