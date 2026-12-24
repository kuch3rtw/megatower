import lobby from './lobby.json';
import { landing, serviceDoor } from '../lab/komachi.json';
import { type Item, type Room } from '../lab/layout';
import { room, furniture, cookStart, passage, street } from '../lab/komachi';
import { findPath, type Cell } from '../lab/path';

export type Exit = Cell & { label: string; to: number };
export type Area = Room & { title: string; items: Item[]; blocked?: Cell[]; exits: Exit[] };
const block = (x: number, y: number): Cell => ({ x, y });
// Only the two landing cells extend beyond the original quarters floor.
const rows = 4;
const landingColumns = -passage.x;
const outside = Array.from({length: landingColumns * rows}, (_,i) =>
  block(landing.x + Math.floor(i/rows),i%rows)
).filter(p => p.y < landing.y || p.y >= landing.y+serviceDoor.span);
export const rooms: Area[] = [
  {
    title: 'Каморка', columns: landing.x+landingColumns, rows,
    items: [], blocked: [block(0, 0), block(0, 1), block(0, 2), block(1, 0), block(2, 0), block(3, 0), block(4, 0), ...outside],
    exits: [{ x: landing.x+landingColumns-1, y: landing.y, label: 'В лапшичную', to: 1 }]
  },
  {
    title: 'Лапшичная', ...room, items: furniture,
    blocked: Array.from({ length: room.rows - room.landingDepth - passage.y - 2 }, (_, y) => block(cookStart.x, passage.y + y + 2)),
    exits: [{ x: 0, y: passage.y, label: 'Каморка', to: 0 }, { ...street, label: 'В холл', to: 2 }]
  },
  {
    title: 'Холл', columns: lobby.columns, rows: lobby.rows,
    items: lobby.furniture as Item[],
    blocked: lobby.fixtures.flatMap(f => Array.from({length:f.width*f.depth},
      (_,i) => block(f.x+i%f.width,f.y+Math.floor(i/f.width)))),
    exits: [{ ...lobby.shop, label: 'Komachi', to: 1 }, { ...lobby.lift, label: 'Лифт', to: 3 }]
  },
];
export const spawn = { x: 1, y: 2 };
export function walk(area: Area, start: Cell, target: Cell) {
  return findPath(area.items, start, [{ ...target, angle: 0 }], area, 0, area.blocked)?.path;
}
