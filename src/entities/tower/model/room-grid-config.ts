import { ramenFurniture } from './ramen-furniture';
import type { FurnitureSprite } from './types';

export const floorCells = 5;
export const wallLevels = 2;
export const floorHeight = 3;
export const doorway = { start: 1, end: floorCells - 1 } as const;
export const levelHeight = 13;

export const interiors = {
  kitchen: {
    range: [0, 1, 1, 3],
    counter: [3, 1, 1, 3],
    seats: [[4, 1, 1, 1], [4, 2, 1, 1], [4, 3, 1, 1]],
    furnished: [0, 1, ...ramenFurniture.counter.size]
  },
  booths: [[0, 1, ...ramenFurniture.booth.size], [3, 1, ...ramenFurniture.booth.size]],
  boothPlanter: [4, 4, ...ramenFurniture.planter.size],
  communal: {
    table: [1, 3, ...ramenFurniture.communalTable.size],
    furnished: [1, 3, ramenFurniture.communalTable.size[0], ramenFurniture.communalTable.size[1] + ramenFurniture.stool.size[1]],
    planter: [0, 0, ...ramenFurniture.planter.size]
  },
  arcade: { cabinets: [[1, 0, 1, 1], [3, 0, 1, 1]], stage: [2, 3, 2, 2] },
  market: { shelf: [0, 1, 1, 3], display: [3, 2, 2, 2], planter: [0, 4, 1, 1] }
} as const;

export const furnitureNames: Record<FurnitureSprite, string> = {
  counter: 'Стойка', booth: 'Кабинка', communal: 'Стол с табуретами', planter: 'Кашпо',
  cyanCabinet: 'Бирюзовый автомат', pinkCabinet: 'Розовый автомат', dance: 'Танцевальная площадка',
  shelf: 'Стеллаж', display: 'Витрина'
};

export const corridorSides = [
  { delta: [-1, 0], path: [0, 1.3, 1.3, 2.4], bench: [0.16, 1.45, 0.66, 2.10], lip: [0.14, 1.45, 0.16, 2.10], marker: [0.07, 2.11, 0.13, 0.78] },
  { delta: [1, 0], path: [3.7, 1.3, 1.3, 2.4], bench: [4.18, 1.45, 0.66, 2.10], lip: [4.70, 1.45, 0.16, 2.10], marker: [4.80, 2.11, 0.13, 0.78] },
  { delta: [0, -1], path: [1.3, 0, 2.4, 1.3], bench: [1.45, 0.16, 2.10, 0.66], lip: [1.45, 0.14, 2.10, 0.16], marker: [2.11, 0.07, 0.78, 0.13] },
  { delta: [0, 1], path: [1.3, 3.7, 2.4, 1.3], bench: [1.45, 4.18, 2.10, 0.66], lip: [1.45, 4.70, 2.10, 0.16], marker: [2.11, 4.80, 0.78, 0.13] }
] as const;
