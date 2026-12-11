export const names = {
  komachi: 'Холодильник', stove: 'Плита', sink: 'Мойка', prep: 'Рабочий стол',
  bar: 'Барная стойка', stool: 'Табурет', vending: 'Автомат',
};
type Cell = [number, number];
export type Item = { kind: keyof typeof names; x: number; y: number; angle: number };
type Spec = { npcFacing: Cell; anchorGroundCenter: Cell; footprint: Cell; workCell: Cell; workCells?: Cell[]; guestCells?: Cell[] };
const files = import.meta.glob<Spec>([
  '../../../art/komachi-cold/komachi_*.json',
  '../../../art/komachi-line/vending/vending_*.json',
  '../../../art/komachi-2099/*/*.json',
  '../../../art/komachi-service/*/*.json',
], { eager: true, import: 'default' });
export const specs = Object.fromEntries(Object.entries(files).map(([path, spec]) =>
  [path.split('/').pop()!.slice(0, -5), spec]));

export const initial: Item[] = [
  {kind:'komachi', x:0, y:0, angle:0}, {kind:'stove', x:1, y:0, angle:0},
  {kind:'sink', x:3, y:0, angle:0}, {kind:'prep', x:5, y:0, angle:180},
  {kind:'bar', x:1, y:2, angle:0}, {kind:'bar', x:3, y:2, angle:0},
  ...[1,2,3,4].map(x => ({kind:'stool' as const, x, y:3, angle:0})),
  {kind:'vending', x:6, y:4, angle:0},
];
export const keyOf = (item: Item) => item.kind === 'stool' ? 'stool' : item.kind + '_' + item.angle;
export const size = (item: Item): Cell => specs[keyOf(item)]?.footprint ?? [1,1];
export const rotate = (item: Item) => ({...item, angle: (item.angle + 90) % 360});
export function cells(item: Item): Cell[] {
  const [w,h] = size(item);
  return Array.from({length:w*h}, (_,i) => [item.x + i%w, item.y + Math.floor(i/w)]);
}
function inside(x: number, y: number) {
  return x >= 0 && x < 7 && y >= 0 && y < 6;
}
function occupant(items: Item[], index: number, x: number, y: number) {
  return items.find((item,i) => i !== index && cells(item).some(([a,b]) => a === x && b === y));
}
export function conflict(items: Item[], index: number, item: Item) {
  const area = cells(item);
  if (area.some(([x,y]) => !inside(x,y))) return 'За границей комнаты';
  if (area.some(([x,y]) => occupant(items,index,x,y))) return 'Место занято';
  return '';
}
export function points(items: Item[], index: number, item: Item) {
  const spec = specs[keyOf(item)];
  if (!spec) return [];
  function point([dx,dy]: Cell, guest: boolean) {
    const x = item.x + dx, y = item.y + dy;
    const other = occupant(items,index,x,y);
    const blocked = !inside(x,y) || (!!other && !(guest && other.kind === 'stool'));
    return {x,y,guest,blocked};
  }
  return [
    ...(spec.workCells ?? [spec.workCell]).map(cell => point(cell, false)),
    ...(spec.guestCells ?? []).map(cell => point(cell, true)),
  ];
}
// The projected center of each rectangle determines painter order for these 1–2 cell sprites.
export function order(items: Item[]) {
  const depth = (item: Item) => item.x + item.y + (size(item)[0] + size(item)[1])/2;
  return items.map((_,i) => i).sort((a,b) => depth(items[a])-depth(items[b]));
}
