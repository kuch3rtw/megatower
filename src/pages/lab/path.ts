import { cells, inside, type Item, type Room } from './layout';

export type Cell = { x: number; y: number };
const directions = [[0,1],[1,0],[0,-1],[-1,0]];
export const direction = (angle: number) => directions[angle/90];
export const facing = (dx: number, dy: number) => directions.findIndex(([x,y]) => dx === x && dy === y)*90;


export function findPath(items: Item[], from: Cell, targets: (Cell & {angle:number})[], room: Room, minY = 0, blocked: Cell[] = []) {
  const id = (p: Cell) => p.y*room.columns+p.x;
  const occupied = new Set(items.flatMap(item => cells(item).map(([x,y]) => id({x,y}))));
  for (const cell of blocked) occupied.add(id(cell));
  const queue = [{cell:from, path:[] as Cell[]}];
  const visited = new Set([id(from)]);
  for (const {cell,path} of queue) {
    const target = targets.find(p => p.x === cell.x && p.y === cell.y);
    if (target) return {path, angle:target.angle};
    for (const [dx,dy] of directions) {
      const next = {x:cell.x+dx,y:cell.y+dy};
      if (next.y < minY || !inside(next.x,next.y,room) ||
          occupied.has(id(next)) || visited.has(id(next))) continue;
      visited.add(id(next));
      queue.push({cell:next,path:[...path,next]});
    }
  }
}
