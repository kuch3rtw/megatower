import { businessExpansion } from './constants';
import { catalog } from './venue-catalog';
import type { Shop } from './types';

export type { Product } from './venue-catalog';

export function furnitureOffers(shop: Shop) {
  const venue = catalog[shop.kind];
  return shop.zone === 'service' ? venue.serviceOffers : venue.offers;
}

export function businessUpgradeEffects(kind: number, level: number) {
  return {
    furniture: catalog[kind].offers.filter(item => item.requiresLevel === level),
    serviceRoom: level === businessExpansion.serviceUnlockLevel
  };
}
