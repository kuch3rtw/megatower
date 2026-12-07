import { roomWorld, type Cell, type Footprint, type Wall } from '../../../../entities/tower';
import { iso } from './scene-art';

export const tableOutline = [
  [0.12, 0], [0.88, 0], [1, 0.16], [1, 0.84],
  [0.88, 1], [0.12, 1], [0, 0.84], [0, 0.16]
] as const;

export function roomPoint(room: Cell, column: number, row: number, level = 0) {
  const { x, y, z } = roomWorld(room, column, row, level);
  return iso(x, y, z);
}

export function footprintCorners(room: Cell, [column, row, width, depth]: Footprint) {
  return [roomPoint(room, column, row), roomPoint(room, column + width, row),
    roomPoint(room, column + width, row + depth), roomPoint(room, column, row + depth)];
}

export function wallPoint(room: Cell, wall: Wall, along: number, level: number) {
  return wall === 'x' ? roomPoint(room, along, 0, level) : roomPoint(room, 0, along, level);
}
