import { catalog, serviceBonuses } from './constants';
import type { FurnitureSprite, Game, Shop } from './types';

export function servicePayment(shop: Shop, equipment?: FurnitureSprite) {
  return catalog[shop.kind].price + (equipment ? serviceBonuses[equipment] ?? 0 : 0);
}

export function earn(g: Game, shop: Shop, equipment?: FurnitureSprite): Game {
  return { ...g, cash: g.cash + servicePayment(shop, equipment), served: g.served + 1 };
}
