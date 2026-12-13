import { size, type Item } from './layout';

// A long worktop can have a nearer centre while its entire footprint is
// behind the cook along one axis. It cannot cover a passing hand.
export function worktopBehind(item: Item, x: number, y: number) {
  if (item.kind !== 'prep' && item.kind !== 'sink' && item.kind !== 'stove') return false;
  const [w,h] = size(item);
  return x >= item.x+w || y >= item.y+h;
}

// Blender coordinates relative to the model origin, before rotation.
// Sources: komachi-cold/komachi.py, komachi-2099/build.py, komachi-service/build.py.
type Anchor = [id: string, label: string, x: number, y: number, z: number];
const anchors: Partial<Record<Item['kind'], Anchor[]>> = {
  komachi: [
    ['door', 'Дверца', 0, -.477, 1.104],
    ['drawer', 'Нижняя ручка', 0, -.477, .81]
  ],
  stove: [['pot', 'Кастрюля', -.453, -.019, 1.547]],
  sink: [['basin', 'Чаша мойки', -.359, -.039, 1.19]],
  prep: [
    ['board', 'Доска', .327, .146, 1.24],
    ['bowl', 'Миска', -.592, .15, 1.285]
  ],
  bar: [
    ['serveLeft', 'Выдача 1', -.5, -.032, 1.19],
    ['serveRight', 'Выдача 2', .5, -.032, 1.19]
  ]
};

function modelPoint(item: Item, x: number, y: number, z: number) {
  const [width, depth] = size(item);
  for (let angle = 0; angle < item.angle; angle += 90) {
    [x, y] = [-y, x];
  }
  // Game rows run opposite to Blender Y.
  return { x: item.x + width / 2 + x, y: item.y + depth / 2 - y, z };
}

export function kitchenAnchors(item: Item) {
  return (anchors[item.kind] ?? []).map(([id, label, x, y, z]) =>
    ({ id, label, ...modelPoint(item, x, y, z) }));
}

// Lower edge of the nozzle ring in komachi-2099/build.py.
export function sinkOutlet(item: Item) {
  return modelPoint(item, -.368, -.047, 1.471);
}

// Top of the copper valve in komachi-2099/build.py.
export function stoveValve(item: Item) {
  return modelPoint(item, -.453, .179, 1.714);
}

export function stoveState(progress: number) {
  const heat = Math.max(0, Math.min(1, progress / .2, (1 - progress) / .16));
  const steam = Math.max(0, Math.min(1, (progress - .18) / .22, (1 - progress) / .18));
  const pulse = Math.max(0, Math.sin(progress * Math.PI * 22 + .7 * Math.sin(progress * 27)));
  return { heat, steam, lid: Math.round(2 * steam * pulse) };
}
