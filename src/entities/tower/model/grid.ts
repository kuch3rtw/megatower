import { firstBlock, legacyGrid } from './constants';
import type { Cell, FloorGrid, Game } from './types';

export const sameCell = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;
export const adjacent = (a: Cell, b: Cell) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
export const landFor = (game: Game) => game.land ?? firstBlock;

export const gridFor = (game: Pick<Game, 'grid'>) => game.grid ?? legacyGrid;

export function gridContains(grid: FloorGrid, { x, y }: Cell) {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 1 && y >= 1 && x <= grid.width && y <= grid.height;
}

export function roomRoute(rooms: Cell[], start: Cell, target: Cell): Cell[] {
  const queue = [[start]];
  const seen = new Set([start]);
  for (const route of queue) {
    const last = route[route.length - 1];
    if (sameCell(last, target)) {
      return route;
    }
    for (const room of rooms) {
      if (!seen.has(room) && adjacent(last, room)) {
        seen.add(room);
        queue.push([...route, room]);
      }
    }
  }
  return [target];
}

export function shopAt(game: Game, { x, y }: Cell) {
  return game.shops.find(shop => shop.x === x && shop.y === y);
}

export function wallEdgeKey(a: Cell, b: Cell) {
  const axis = a.x === b.x ? 'x' : 'y';
  return `${axis}:${Math.max(a.x, b.x)}:${Math.max(a.y, b.y)}`;
}
