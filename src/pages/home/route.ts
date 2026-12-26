import quarters from './quarters.json';
import duct from './duct.json';
import lobby from './lobby.json';
import { landing, serviceDoor, diningDoorY } from '../lab/komachi.json';
import { type Item, type Room } from '../lab/layout';
import { room, furniture, kitchen, stations, passage, street } from '../lab/komachi';
import { findPath, type Cell } from '../lab/path';

export type Exit = Cell & { label: string; to: number; duct?: boolean; movePlant?: boolean };
export type Area = Room & { title: string; items: Item[]; blocked?: Cell[]; exits: Exit[] };
const block = (x: number, y: number): Cell => ({ x, y });
// Only the two landing cells extend beyond the original quarters floor.
const {rows,fixtures} = quarters;
const spawn = quarters.actions.bunk.at;
const furnitureCells = Object.values(fixtures).flatMap(({x,y,width,depth})=>
  Array.from({length:width*depth},(_,i)=>block(x+i%width,y+Math.floor(i/width))));
const landingColumns = -passage.x;
const outside = Array.from({length: landingColumns * rows}, (_,i) =>
  block(landing.x + Math.floor(i/rows),i%rows)
).filter(p => p.y < landing.y || p.y >= landing.y+serviceDoor.span);
export const rooms: Area[] = [
  {
    title: 'Каморка', columns: landing.x+landingColumns, rows,
    items: [], blocked: [...furnitureCells, ...outside],
    exits: [{ x: landing.x+landingColumns-1, y: landing.y, label: 'На кухню', to: 1 }]
  },
  {
    title: 'Кухня', ...kitchen, items: stations,
    exits: [{ x: 0, y: passage.y, label: 'Каморка', to: 0 }, { ...kitchen.sideLanding, label: 'В зал', to: 2 }]
  },
  {
    title: 'Зал', ...room, items: furniture,
    exits: [{ x: 0, y: diningDoorY, label: 'Кухня', to: 1 }, { ...street, label: 'В холл', to: 3 }]
  },
  {
    title: 'Холл', columns: lobby.columns, rows: lobby.rows,
    items: lobby.furniture as Item[],
    blocked: lobby.fixtures.flatMap(f => Array.from({length:f.width*f.depth},
      (_,i) => block(f.x+i%f.width,f.y+Math.floor(i/f.width)))),
    exits: [{ ...lobby.shop, label: 'В зал', to: 2 }, { ...lobby.lift, label: 'Лифт', to: 4 }]
  },
];
const covers = new Map<Area,'quarters'|'lobby'>([[rooms[0],'quarters'],[rooms[3],'lobby']]);
export function planterCell(area:Area,slide=0) {
  const key = covers.get(area);
  if (!key) return;
  const door = duct[key];
  return {x:door.x+duct.slide[key].x*slide,y:door.y+duct.slide[key].y*slide};
}

export function approach(area:Area) {
  return duct.approach[covers.get(area)!];
}

export { spawn };

// Only a running warehouse session may resume at the service lift.
export function hubEntry(start?:string) {
  return start==='technical'
    ? { index:3, point:rooms[3].exits.find(exit=>exit.to===4)! }
    : { index:0, point:spawn };
}
export function walk(area: Area, start: Cell, target: Cell,open=false,avoid?:Cell) {
  const plant = planterCell(area,Number(open));
  const blocked = plant ? [...(area.blocked ?? []),plant] : area.blocked;
  return findPath(area.items, start, [{ ...target, angle: 0 }], area, 0, avoid ? [...(blocked ?? []), avoid] : blocked)?.path;
}

// Both the held preview and the committed walk must finish the current edge
// before turning. A stop may also leave Ren between two cell centres.
export function planWalk(area:Area, pos:Cell, next:Cell|undefined, target:Cell,open=false,avoid?:Cell) {
  const start = next ?? {x:Math.round(pos.x),y:Math.round(pos.y)};
  const route = walk(area,start,target,open,avoid);
  if (!route) return;
  return start.x===pos.x && start.y===pos.y ? route : [start,...route];
}
