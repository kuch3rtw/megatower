import type { Cell, FloorGrid, FurnitureSprite } from './types';

export const catalog = [
  { name: 'Лапшичная', cost: 120, price: 9, color: 0xe8a45c },
  { name: 'Аркада', cost: 180, price: 14, color: 0xc878f2 },
  { name: 'Кибермаркет', cost: 240, price: 19, color: 0x55e0c3 }
];
export const firstBlock: Cell[] = [{ x: 2, y: 2 }, { x: 3, y: 2 }, { x: 2, y: 3 }, { x: 3, y: 3 }];
export const legacyGrid: FloorGrid = { width: 5, height: 5 };
export const initialSandboxLots = Array.from({ length: legacyGrid.width * legacyGrid.height }, (_, index) => ({
  x: index % legacyGrid.width + 1, y: Math.floor(index / legacyGrid.width) + 1
}));
export const LAND_COST = 70;
export const CORRIDOR_COST = 25;
export const FLOOR_COST = 200;
export const GENERATOR_COST = 80;
export const commonRoomLimit = 2;
export const roomLimit = commonRoomLimit + 1;
export const businessExpansion = { serviceUnlockLevel: 2 };
export const demoBooth = 'demo:booth';
export const serviceRoomNames = ['Служебная кухня', 'Кабинет аркады', 'Склад кибермаркета'] as const;
export const serviceBonuses: Partial<Record<FurnitureSprite, number>> = {
  booth: 1, communal: 3, pinkCabinet: 4, display: 6
};
