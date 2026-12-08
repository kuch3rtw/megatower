import type { Cell, Footprint } from './types';

type FurnitureDefinition = {
  label: string;
  category: string;
  base: Footprint;
  baseStops: Cell[];
  action?: 'eat' | 'browse' | 'play';
  serviceBonus?: number;
};

export const furnitureDefinitions = {
  booth: { label: 'Кабинка', category: 'Зал', base: [0, 0, 2, 2], baseStops: [{ x: 2.25, y: 0.75 }], action: 'eat', serviceBonus: 1 },
  communal: {
    label: 'Стол с табуретами', category: 'Зал', base: [0, 0, 3, 2],
    baseStops: [{ x: 0.75, y: -0.25 }, { x: 2.25, y: -0.25 }], action: 'eat', serviceBonus: 3
  },
  counter: { label: 'Стойка', category: 'Зал', base: [0, 0, 1, 3], baseStops: [] },
  cyanCabinet: {
    label: 'Бирюзовый автомат', category: 'Техника', base: [0, 0, 1, 1], baseStops: [{ x: 0.75, y: 1.25 }], action: 'play'
  },
  pinkCabinet: {
    label: 'Розовый автомат', category: 'Техника', base: [0, 0, 1, 1], baseStops: [{ x: 0.75, y: 1.25 }], action: 'play', serviceBonus: 4
  },
  dance: { label: 'Танцевальная площадка', category: 'Техника', base: [0, 0, 2, 2], baseStops: [], action: 'play' },
  display: {
    label: 'Витрина', category: 'Зал', base: [0, 0, 2, 2], baseStops: [{ x: -0.25, y: 1.25 }], action: 'browse', serviceBonus: 6
  },
  shelf: { label: 'Стеллаж', category: 'Зал', base: [0, 0, 1, 3], baseStops: [], action: 'browse' },
  planter: { label: 'Кашпо', category: 'Декор', base: [0, 0, 1, 1], baseStops: [] }
} satisfies Record<string, FurnitureDefinition>;

export type FurnitureSprite = keyof typeof furnitureDefinitions;

export function furnitureDefinition(name: FurnitureSprite): FurnitureDefinition {
  return furnitureDefinitions[name];
}
