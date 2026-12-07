import { sameCell, type Cell, type CounterPlacement, type FurnitureTransfer, type Shop } from '../game/engine';
import { ramenFurniture } from '../game/ramen-furniture';
import { placeInteractionSlot, type InteractionSlot } from './interaction-slots';
import { iso } from './scene-art';
import type { Furniture } from './interior-sprites';

export const floorCells = 5;
export const wallLevels = 2;
export const floorHeight = 3;
export const doorway = { start: 1, end: floorCells - 1 } as const;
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
    furnished: [0, 1, ...ramenFurniture.counter.size]
  },
  booths: [[0, 1, ...ramenFurniture.booth.size], [3, 1, ...ramenFurniture.booth.size]],
  boothPlanter: [4, 4, ...ramenFurniture.planter.size],
  communal: {
    table: [1, 3, ...ramenFurniture.communalTable.size],
    furnished: [1, 3, ramenFurniture.communalTable.size[0], ramenFurniture.communalTable.size[1] + ramenFurniture.stool.size[1]],
    planter: [0, 0, ...ramenFurniture.planter.size]
  },
  arcade: { cabinets: [[1, 0, 1, 1], [3, 0, 1, 1]], stage: [2, 3, 2, 2] },
  market: { shelf: [0, 1, 1, 3], display: [3, 2, 2, 2], planter: [0, 4, 1, 1] }
} as const;

export const furnitureNames: Record<Furniture, string> = {
  counter: 'Стойка', booth: 'Кабинка', communal: 'Стол с табуретами', planter: 'Кашпо',
  cyanCabinet: 'Бирюзовый автомат', pinkCabinet: 'Розовый автомат', dance: 'Танцевальная площадка',
  shelf: 'Стеллаж', display: 'Витрина'
};

export function furnitureId(name: Furniture, [column, row]: Footprint) {
  return `${name}:${column}:${row}`;
}

export function placedFootprint([, , width, depth]: Footprint, { column, row, rotated }: CounterPlacement): Footprint {
  return [column, row, rotated ? depth : width, rotated ? width : depth];
}

export function placedFurniture(id: string, { name, base, baseStops, placement }: FurnitureTransfer) {
  const footprint = placedFootprint(base, placement);
  const slots = baseStops.map(({ x, y }, index) => {
    const approach = { x: x - base[0], y: y - base[1] };
    const clamp = (value: number, size: number) => Math.min(size - 0.25, Math.max(0.25, value));
    const anchor = { x: clamp(approach.x, base[2]), y: clamp(approach.y, base[3]) };
    const facing = { x: Math.sign(anchor.x - approach.x), y: Math.sign(anchor.y - approach.y) };
    if (name === 'booth') {
      anchor.x += facing.x * 0.4;
      anchor.y += facing.y * 0.4;
    }
    const seated = name === 'booth' || name === 'communal';
    const action = seated ? 'eat' : name === 'display' || name === 'shelf' ? 'browse' : 'play';
    return placeInteractionSlot({
      id: `${id}:visitor:${index}`, equipment: name, role: 'visitor', approach,
      anchor: seated ? anchor : approach, facing, pose: seated ? 'seated' : 'standing', action
    }, base, placement);
  });
  return { id, name, base, baseStops, placement, footprint, slots, stops: slots.map(slot => slot.approach) };
}

function roomFurnitureDefaults(shop: Pick<Shop, 'kind' | 'furniture' | 'zone' | 'bare'>, rank: number) {
  if (shop.bare) return [];
  const item = (name: Furniture, base: Footprint, baseStops: Cell[] = []) => {
    const id = furnitureId(name, base);
    const placement = shop.furniture?.[id] ?? { column: base[0], row: base[1], rotated: false };
    return placedFurniture(id, { name, base, baseStops, placement });
  };
  if (shop.zone === 'service') return [item('shelf', [2, 2, 1, 1]), item('planter', [4, 4, 1, 1])];
  if (shop.kind === 0) {
    if (rank === 0) return [];
    if (rank === 2) return [item('communal', interiors.communal.furnished, [{ x: 1.75, y: 2.75 }, { x: 3.25, y: 2.75 }]),
      item('planter', interiors.communal.planter)];
    return [item('booth', interiors.booths[0], [{ x: 2.25, y: 1.75 }]),
      item('booth', interiors.booths[1], [{ x: 2.75, y: 2.75 }]), item('planter', interiors.boothPlanter)];
  }
  if (shop.kind === 1) return [item('cyanCabinet', interiors.arcade.cabinets[0], [{ x: 1.75, y: 1.25 }]),
    item('pinkCabinet', interiors.arcade.cabinets[1], [{ x: 3.75, y: 1.25 }]),
    item('dance', interiors.arcade.stage, [{ x: 2.75, y: 2.75 }])];
  return [item('shelf', interiors.market.shelf, [{ x: 1.25, y: 2.25 }]),
    item('display', interiors.market.display, [{ x: 2.75, y: 3.25 }]), item('planter', interiors.market.planter)];
}

export function roomFurniture(shop: Pick<Shop, 'kind' | 'furniture' | 'transferredFurniture' | 'zone' | 'bare'>, rank: number) {
  return [...roomFurnitureDefaults(shop, rank).filter(item => shop.furniture?.[item.id] !== null),
    ...Object.entries(shop.transferredFurniture ?? {}).map(([id, item]) => placedFurniture(id, item))];
}

export function counterFootprint({ column, row, rotated }: CounterPlacement): Footprint {
  const [width, depth] = ramenFurniture.counter.size;
  return [column, row, rotated ? depth : width, rotated ? width : depth];
}

export function counterSlots(placement: CounterPlacement) {
  const base = counterFootprint({ column: 0, row: 0, rotated: false });
  const [, , width] = base;
  const visitors: InteractionSlot[] = [0.25, 1.75, 2.75].map((y, index) => ({
    id: `counter:visitor:${index}`, role: 'visitor', approach: { x: width + 0.25, y },
    anchor: { x: width + 0.25, y }, facing: { x: -1, y: 0 }, pose: 'standing', action: 'eat'
  }));
  const approach = { x: width + 0.25, y: 0.75 };
  const worker: InteractionSlot = {
    id: 'counter:worker:0', role: 'worker', approach, anchor: { x: width - 0.25, y: 0.75 },
    facing: { x: 1, y: 0 }, pose: 'standing', action: 'serve'
  };
  return [...visitors, worker].map(slot => placeInteractionSlot(slot, base, placement));
}

export function groupCounter(group: Shop[]) {
  const shop = group.find(room => room.counterPlacement) ?? group[0];
  const placement = shop.counterPlacement ?? {
    column: interiors.kitchen.furnished[0], row: interiors.kitchen.furnished[1], rotated: false
  };
  return { shop, placement, footprint: counterFootprint(placement) };
}

export function canFitFurniture([column, row, width, depth]: Footprint, obstacles: Footprint[]) {
  const endColumn = column + width;
  const endRow = row + depth;
  return column >= 0 && row >= 0 && endColumn <= floorCells && endRow <= floorCells
    && !obstacles.some(([x, y, w, d]) => column < x + w && endColumn > x && row < y + d && endRow > y);
}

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

export function footprintCorners(room: Cell, [column, row, width, depth]: Footprint) {
  return [roomPoint(room, column, row), roomPoint(room, column + width, row),
    roomPoint(room, column + width, row + depth), roomPoint(room, column, row + depth)];
}

export function wallPoint(room: Cell, wall: Wall, along: number, level: number) {
  return wall === 'x' ? roomPoint(room, along, 0, level) : roomPoint(room, 0, along, level);
}
