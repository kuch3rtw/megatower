import { fixtures, seatHeights } from './komachi.json';
export type Room = {columns: number; rows: number; entranceX?: number; guestLane?: number; landingDepth?: number; sideLanding?: { x:number; y:number; span:number }};
export const names = {
  komachi: 'Холодильник', stove: 'Плита', sink: 'Мойка', prep: 'Рабочий стол',
  cupboard: 'Шкаф', staffGate: 'Служебная калитка', bench: 'Диван', windowTable: 'Стол у окна', soloTable: 'Стол на одного', ticket: 'Автомат заказа',
  table: 'Обеденный стол', chair: 'Стул',
  till: 'Касса', bar: 'Барная стойка', stool: 'Табурет', vending: 'Автомат',
};
type Cell = [number, number];
export type Item = { kind: keyof typeof names; x: number; y: number; angle: number };
type Spec = { seatHeight?: number; npcFacing: Cell; anchorGroundCenter: Cell; footprint: Cell; places?: Cell[]; facing?: Cell; workCell?: Cell; workCells?: Cell[]; guestCells?: Cell[] };
const files = import.meta.glob<Spec>([
  '../../../art/komachi-cold/komachi_*.json',
  '../../../art/komachi-line/vending/vending_*.json',
  '../../../art/komachi-2099/*/*.json',
  '../../../art/komachi-service/*/*.json',
  '../../../art/komachi-night/{chair,table}/*_[0-9]*.json',
], { eager: true, import: 'default' });
export const specs = Object.fromEntries(Object.entries(files).map(([path, spec]) =>
  [path.split('/').pop()!.slice(0, -5), spec]));

// The guest atlas was authored sitting on the Night chair.
export const poseHeight = specs.chair_0.seatHeight!;
export function seatHeight(item:Item) {
  return item.kind==='bench' || item.kind==='stool' ? seatHeights[item.kind] : poseHeight;
}

function dining(x: number, y: number, angle: number): Item[] {
  const table: Item = {kind:'table', x, y, angle};
  const {places, footprint:[w,h]} = specs[keyOf(table)];
  const chairs = places!.map(([dx,dy]): Item => ({
    kind:'chair', x:x+dx, y:y+dy,
    angle: dx<0 ? 90 : dx>=w ? 270 : dy<h ? 0 : 180,
  }));
  return [table,...chairs];
}

export const initial: Item[] = [
  {kind:'komachi', x:0, y:0, angle:0}, {kind:'stove', x:1, y:0, angle:0},
  {kind:'sink', x:3, y:0, angle:0}, {kind:'prep', x:5, y:0, angle:180},
  {kind:'bar', x:1, y:2, angle:0}, {kind:'bar', x:3, y:2, angle:0},
  ...[1,2,3,4].map(x => ({kind:'stool' as const, x, y:3, angle:0})),
  {kind:'vending', x:7, y:0, angle:0},
  ...dining(2,4,0),
  {kind:'till', x:0, y:2, angle:180},
];
// Additions occupy only newly released cells, even after a custom layout.
export const stages = [
  {columns:8, rows:7, additions:initial},
  {columns:9, rows:9, additions:[...dining(1,7,180), ...dining(6,7,0)]},
  {columns:12, rows:12, additions:[...dining(6,9,0), ...dining(9,6,90)]},
];
export function keyOf(item: Item): string { return item.kind === 'stool' ? 'stool' : item.kind + '_' + item.angle; }
export const size = (item: Item): Cell => specs[keyOf(item)]?.footprint ?? (fixtures as Partial<Record<Item['kind'],Cell>>)[item.kind] ?? [1,1];
export const rotate = (item: Item) => ({...item, angle: (item.angle + 90) % 360});
export function cells(item: Item): Cell[] {
  const [w,h] = size(item);
  return Array.from({length:w*h}, (_,i) => [item.x + i%w, item.y + Math.floor(i/w)]);
}
export function inside(x: number, y: number, {columns,rows,entranceX,landingDepth}: Room) {
  if (landingDepth && entranceX !== undefined && y >= rows-landingDepth)
    return y < rows && x >= entranceX && x < entranceX+2;
  return x >= 0 && x < columns && y >= 0 && y < rows;
}
function occupant(items: Item[], index: number, x: number, y: number) {
  return items.find((item,i) => i !== index && cells(item).some(([a,b]) => a === x && b === y));
}
// The sliding leaf occupies the first bay on the lower-left wall.
export function entrance(room: Room) {
  return { x: room.entranceX ?? (room.rows === stages[0].rows ? 5 : 4), y: room.rows - 1 };
}

export function conflict(items: Item[], index: number, item: Item, room: Room = stages[0]) {
  const area = cells(item);
  if (area.some(([x,y]) => !inside(x,y,room))) return 'За границей комнаты';
  const door = entrance(room);
  if (area.some(([x,y]) => x === door.x && y === door.y)) return 'Здесь вход';
  if (area.some(([x,y]) => occupant(items,index,x,y))) return 'Место занято';
  return '';
}
export function points(items: Item[], index: number, item: Item, room: Room = stages[0]) {
  const spec = specs[keyOf(item)];
  if (!spec) return [];
  function point([dx,dy]: Cell, guest: boolean) {
    const x = item.x + dx, y = item.y + dy;
    const other = occupant(items,index,x,y);
    const facing = other && specs[keyOf(other)]?.facing;
    const seated = item.kind === 'table' && other?.kind === 'chair' && facing &&
      cells(item).some(([a,b]) => a===x+facing[0] && b===y+facing[1]);
    const compatible = guest && (seated || (item.kind === 'bar' && other?.kind === 'stool'));
    const blocked = !inside(x,y,room) || (!!other && !compatible);
    return {x,y,guest,blocked};
  }
  return [
    ...(spec.workCells ?? (spec.workCell ? [spec.workCell] : [])).map(cell => point(cell, false)),
    ...(spec.guestCells ?? spec.places ?? []).map(cell => point(cell, true)),
  ];
}
// The projected center of each rectangle determines painter order for these furniture sprites.
export function order(items: Item[]) {
  const depth = (item: Item) => item.x + item.y + (size(item)[0] + size(item)[1])/2;
  return items.map((_,i) => i).sort((a,b) => depth(items[a])-depth(items[b]));
}
