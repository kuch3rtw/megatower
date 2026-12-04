import type { Cell } from '../game/engine';
import { iso } from './scene-art';

export const floorCells = 5;
export const wallLevels = 2;
export const floorHeight = 3;
const levelHeight = 13;

export type Wall = 'x' | 'y';
export type Footprint = readonly [column: number, row: number, width: number, depth: number];

export const tableOutline = [
  [0.12, 0], [0.88, 0], [1, 0.16], [1, 0.84],
  [0.88, 1], [0.12, 1], [0, 0.84], [0, 0.16]
] as const;

export const interiors = {
  kitchen: {
    range: [0, 1, 1, 3],
    counter: [3, 1, 1, 3],
    seats: [[4, 1, 1, 1], [4, 2, 1, 1], [4, 3, 1, 1]],
    furnished: [0, 1, 3, 3]
  },
  booths: [[0, 1, 2, 2], [3, 1, 2, 2]],
  boothPlanter: [4, 4, 1, 1],
  communal: { table: [1, 3, 3, 1], furnished: [1, 3, 3, 2], planter: [0, 0, 1, 1] },
  arcade: { cabinets: [[1, 0, 1, 1], [3, 0, 1, 1]], stage: [2, 3, 2, 2] },
  market: { shelf: [0, 1, 1, 3], display: [3, 2, 2, 2], planter: [0, 4, 1, 1] }
} as const;

export const corridorSides = [
  { delta: [-1, 0], path: [0, 1.3, 1.3, 2.4], bench: [0.16, 1.45, 0.66, 2.10], lip: [0.14, 1.45, 0.16, 2.10], marker: [0.07, 2.11, 0.13, 0.78] },
  { delta: [1, 0], path: [3.7, 1.3, 1.3, 2.4], bench: [4.18, 1.45, 0.66, 2.10], lip: [4.70, 1.45, 0.16, 2.10], marker: [4.80, 2.11, 0.13, 0.78] },
  { delta: [0, -1], path: [1.3, 0, 2.4, 1.3], bench: [1.45, 0.16, 2.10, 0.66], lip: [1.45, 0.14, 2.10, 0.16], marker: [2.11, 0.07, 0.78, 0.13] },
  { delta: [0, 1], path: [1.3, 3.7, 2.4, 1.3], bench: [1.45, 4.18, 2.10, 0.66], lip: [1.45, 4.70, 2.10, 0.16], marker: [2.11, 4.80, 0.78, 0.13] }
] as const;

export function corridorSideIsOpen(room: Cell, neighbors: Cell[], [dx, dy]: readonly [number, number]) {
  return neighbors.some(cell => cell.x === room.x + dx && cell.y === room.y + dy);
}

export function corridorFurniture(room: Cell, neighbors: Cell[]) {
  const closed = corridorSides.filter(side => !corridorSideIsOpen(room, neighbors, side.delta));
  const side = closed.length ? closed[(room.x + room.y) % closed.length] : undefined;
  // Keep the centre of a front edge clear for an entrance.
  const bench = side?.delta[0] === 1
    ? { bench: [4.18, 0.19, 0.66, 1.36], lip: [4.70, 0.19, 0.16, 1.36] } as const
    : side?.delta[1] === 1
      ? { bench: [0.19, 4.18, 1.36, 0.66], lip: [0.19, 4.70, 1.36, 0.16] } as const
      : side;
  const planterCell = room.x % 2 === room.y % 2 ? 0 : floorCells - 1;
  const planterSize = 0.91;
  const planterStart = planterCell + (1 - planterSize) / 2;
  const planter: Footprint = [planterStart, planterStart, planterSize, planterSize];
  return { bench, planter };
}

export function roomWorld(room: Cell, column: number, row: number, level = 0) {
  return {
    x: room.x - 0.5 + column / floorCells,
    y: room.y - 0.5 + row / floorCells,
    z: floorHeight + level * levelHeight
  };
}

export function roomPoint(room: Cell, column: number, row: number, level = 0) {
  const { x, y, z } = roomWorld(room, column, row, level);
  return iso(x, y, z);
}

export function wallPoint(room: Cell, wall: Wall, along: number, level: number) {
  return wall === 'x' ? roomPoint(room, along, 0, level) : roomPoint(room, 0, along, level);
}
