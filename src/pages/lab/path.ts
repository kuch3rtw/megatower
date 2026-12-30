import { gridRoute } from '../../entities/shift';
import { cells, inside, type Item, type Room } from './layout';

export type Cell = { x: number; y: number };
const directions = [[0,1],[1,0],[0,-1],[-1,0]];
const steps = directions.map(([x,y]) => ({x,y}));
export const direction = (angle: number) => directions[angle/90];
export const facing = (dx: number, dy: number) => directions.findIndex(([x,y]) => dx === x && dy === y)*90;


export function findPath(items: Item[], from: Cell, targets: (Cell & {angle:number})[], room: Room, minY = 0, blocked: Cell[] = []) {
  const id = (p: Cell) => p.y*room.columns+p.x;
  const occupied = new Set(items.flatMap(item => cells(item).map(([x,y]) => id({x,y}))));
  for (const cell of blocked) occupied.add(id(cell));
  const targetAt = (cell: Cell) => targets.find(p => p.x === cell.x && p.y === cell.y);
  const path = gridRoute(from, steps, cell => !!targetAt(cell),
    (_, next) => next.y >= minY && inside(next.x,next.y,room) && !occupied.has(id(next)));
  if (path) return {path, angle:targetAt(path.at(-1) ?? from)!.angle};
}
