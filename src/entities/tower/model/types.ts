import type { FurnitureSprite } from './furniture-definitions';

export type { FurnitureSprite } from './furniture-definitions';

export type Cell = { x: number; y: number };
export type CounterPlacement = { column: number; row: number; rotated: boolean };
export type Footprint = readonly [column: number, row: number, width: number, depth: number];
export type FurnitureTransfer = {
  name: FurnitureSprite;
  base: Footprint;
  baseStops: Cell[];
  paid?: number;
  placement: CounterPlacement;
};
export type RoomStyle = { finish?: 'industrial'; lighting?: 'warm' | 'cool'; sign?: boolean; decor?: boolean };
export type Shop = Cell & {
  kind: number;
  level: number;
  style?: RoomStyle;
  businessId?: string;
  businessOrder?: number;
  bare?: boolean;
  zone?: 'common' | 'service' | 'legacy';
  counterPlacement?: CounterPlacement;
  furniture?: Record<string, CounterPlacement | null>;
  transferredFurniture?: Record<string, FurnitureTransfer>;
};
export type RoomDoor = readonly [Cell, Cell];
export type WallTool = 'wall' | 'door' | 'remove';
export type WallOverrides = Record<string, WallTool>;
export type FloorGrid = { width: number; height: number };
export type FloorLayout = {
  grid?: FloorGrid;
  land: Cell[];
  shops: Shop[];
  corridors: Cell[];
  roomDoors?: RoomDoor[];
  roomWalls?: WallOverrides;
};
export type Generator = Cell & { level: number };
export type Game = {
  cash: number;
  traffic: number;
  shops: Shop[];
  served: number;
  day: number;
  done: string[];
  generator?: Generator;
  grid?: FloorGrid;
  land?: Cell[];
  corridors?: Cell[];
  upperFloors?: FloorLayout[];
  roomDoors?: RoomDoor[];
  roomWalls?: WallOverrides;
  wallVersion?: 1;
};
export type Wall = 'x' | 'y';
