import { sameCell, type Cell, type CounterPlacement, type FurnitureTransfer, type Shop } from '../game/engine';
import { ramenFurniture } from '../game/ramen-furniture';
import { iso } from './scene-art';
import type { Furniture } from './interior-sprites';

export const floorCells = 5;
export const wallLevels = 2;
export const floorHeight = 3;
export const doorway = { start: 1, end: floorCells - 1 } as const;
const levelHeight = 13;

export type Wall = 'x' | 'y';
export type Footprint = readonly [column: number, row: number, width: number, depth: number];

export function roomWallMode(room: Cell, axis: Wall, group: Cell[], neighbors: Cell[]) {
  const neighbor = axis === 'x' ? { x: room.x, y: room.y - 1 } : { x: room.x - 1, y: room.y };
  if (group.some(item => sameCell(item, neighbor))) {
    return 'open';
  }
  if (neighbors.some(item => sameCell(item, neighbor))) {
    return 'door';
  }
  return group.some(item => axis === 'x' ? item.y < room.y : item.x < room.x) ? 'cut' : 'full';
}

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
  const stops = baseStops.map(({ x, y }) => placement.rotated
    ? { x: placement.column + y - base[1], y: placement.row + x - base[0] }
    : { x: placement.column + x - base[0], y: placement.row + y - base[1] });
  return { id, name, base, baseStops, placement, footprint, stops };
}

function roomFurnitureDefaults(shop: Pick<Shop, 'kind' | 'furniture'>, rank: number) {
  const item = (name: Furniture, base: Footprint, baseStops: Cell[] = []) => {
    const id = furnitureId(name, base);
    const placement = shop.furniture?.[id] ?? { column: base[0], row: base[1], rotated: false };
    return placedFurniture(id, { name, base, baseStops, placement });
  };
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

export function roomFurniture(shop: Pick<Shop, 'kind' | 'furniture' | 'transferredFurniture'>, rank: number) {
  return [...roomFurnitureDefaults(shop, rank).filter(item => shop.furniture?.[item.id] !== null),
    ...Object.entries(shop.transferredFurniture ?? {}).map(([id, item]) => placedFurniture(id, item))];
}

export function counterFootprint({ column, row, rotated }: CounterPlacement): Footprint {
  const [width, depth] = ramenFurniture.counter.size;
  return [column, row, rotated ? depth : width, rotated ? width : depth];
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

export function wallPoint(room: Cell, wall: Wall, along: number, level: number) {
  return wall === 'x' ? roomPoint(room, along, 0, level) : roomPoint(room, 0, along, level);
}
