import { businessExpansion } from './constants';
import type { FurnitureTransfer, Shop } from './types';

export type Product = Omit<FurnitureTransfer, 'placement' | 'paid'> & { price: number; limit: number; role: string; requiresLevel?: number };

const planter: Product = { name: 'planter', base: [0, 0, 1, 1], baseStops: [], price: 25, limit: 3, role: 'Декор' };
const shelf: Product = { name: 'shelf', base: [0, 0, 1, 3], baseStops: [], price: 55, limit: 2, role: 'Хранение' };
const catalog: readonly (readonly Product[])[] = [
  [
    { name: 'booth', base: [0, 0, 2, 2], baseStops: [{ x: 2.25, y: 0.75 }], price: 90, limit: 2, role: 'Посадка посетителя' },
    { name: 'communal', base: [0, 0, 3, 2], baseStops: [{ x: 0.75, y: -0.25 }, { x: 2.25, y: -0.25 }],
      price: 120, limit: 1, requiresLevel: 2, role: 'Два места для посетителей' },
    planter
  ],
  [
    { name: 'cyanCabinet', base: [0, 0, 1, 1], baseStops: [{ x: 0.75, y: 1.25 }], price: 85, limit: 3, role: 'Игровое место' },
    { name: 'pinkCabinet', base: [0, 0, 1, 1], baseStops: [{ x: 0.75, y: 1.25 }], price: 85, limit: 3, requiresLevel: 2, role: 'Игровое место' },
    planter
  ],
  [
    { ...shelf, baseStops: [{ x: 1.25, y: 1.25 }], role: 'Выкладка' },
    { name: 'display', base: [0, 0, 2, 2], baseStops: [{ x: -0.25, y: 1.25 }], price: 100, limit: 2, requiresLevel: 2, role: 'Выкладка' },
    planter
  ]
];

export function furnitureOffers(shop: Shop) {
  return shop.zone === 'service' ? [shelf, planter] : catalog[shop.kind];
}

export function businessUpgradeEffects(kind: number, level: number) {
  return {
    furniture: catalog[kind].filter(item => item.requiresLevel === level),
    serviceRoom: level === businessExpansion.serviceUnlockLevel
  };
}
