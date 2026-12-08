import type { Cell, FloorGrid } from './types';

export { catalog } from './venue-catalog';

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
