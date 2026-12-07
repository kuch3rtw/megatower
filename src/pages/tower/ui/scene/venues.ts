import { sameCell, type Cell, type Shop } from '../../../../entities/tower';
import type { TowerCell } from './scene-art';

export const towerPreviewLand: Cell[] = [
  { x: 2, y: 2 }, { x: 3, y: 2 }, { x: 4, y: 2 },
  { x: 2, y: 3 }, { x: 3, y: 3 }, { x: 4, y: 3 }
];

const towerPreviewCorridors: Cell[] = [{ x: 3, y: 2 }, { x: 3, y: 3 }];
export const towerPreviewFloors: { name: string; shops: Shop[]; corridors: Cell[] }[] = [
  { name: 'Лапшичная', shops: [{ x: 2, y: 2, kind: 0, level: 1 }, { x: 2, y: 3, kind: 0, level: 1 }], corridors: towerPreviewCorridors },
  { name: 'Аркада', shops: [{ x: 2, y: 3, kind: 1, level: 1 }, { x: 4, y: 2, kind: 1, level: 1 }], corridors: towerPreviewCorridors },
  { name: 'Кибермаркет', shops: [{ x: 2, y: 2, kind: 2, level: 1 }, { x: 4, y: 3, kind: 2, level: 1 }], corridors: towerPreviewCorridors }
];

export function towerPreviewStructure(activeFloor: number, fixtures: ReadonlyMap<number, readonly Cell[]>): TowerCell[][] {
  const levels = towerPreviewFloors.slice(0, activeFloor + 1).map(({ shops, corridors }, floor) => [
    ...shops.map(({ x, y }) => ({ x, y, kind: 'room' as const })),
    ...corridors.map(({ x, y }) => ({ x, y, kind: 'corridor' as const })),
    ...(fixtures.get(floor) ?? []).map(({ x, y }) => ({ x, y, kind: 'fixture' as const }))
  ]);
  return withTowerSupports(levels);
}

export function withTowerSupports(levels: TowerCell[][]): TowerCell[][] {
  const cellsAbove = new Map<string, Cell>();
  return levels.map((_, offset) => {
    const floor = levels.length - 1 - offset;
    const cells = levels[floor];
    const supported: TowerCell[] = [
      ...cells,
      ...[...cellsAbove.values()].filter(cell => !cells.some(item => sameCell(item, cell)))
        .map(cell => ({ ...cell, kind: 'support' as const }))
    ];
    for (const { x, y } of cells) {
      cellsAbove.set(`${x}:${y}`, { x, y });
    }
    return supported;
  }).reverse();
}

export const previewShops: Shop[] = [
  { x: 2, y: 2, kind: 0, level: 1 },
  { x: 3, y: 2, kind: 0, level: 1 },
  { x: 2, y: 3, kind: 0, level: 1 },
  { x: 3, y: 3, kind: 1, level: 1 }
];

export const previewCorridors: Cell[] = [{ x: 4, y: 2 }, { x: 4, y: 3 }];
export const previewLand: Cell[] = [...previewShops, ...previewCorridors];

export const venues = [
  {
    key: 'ramen-board',
    board: new URL('../assets/venues/ramen-board.png', import.meta.url).href,
    image: new URL('../assets/venues/ramen-cutaway.png', import.meta.url).href,
    anchorY: 0.62,
    tileWidth: 111,
    zones: ['Открытая кухня', 'Стойка с посадкой', 'Столик в нише']
  },
  {
    key: 'arcade-board',
    board: new URL('../assets/venues/arcade-board.png', import.meta.url).href,
    image: new URL('../assets/venues/arcade-cutaway.png', import.meta.url).href,
    anchorY: 0.577,
    tileWidth: 112,
    zones: ['Ряд игровых автоматов', 'Площадка ритм-игры', 'Свободный проход']
  },
  {
    key: 'cyber-board',
    board: new URL('../assets/venues/cyber-board.png', import.meta.url).href,
    image: new URL('../assets/venues/cyber-cutaway.png', import.meta.url).href,
    anchorY: 0.55,
    tileWidth: 113,
    zones: ['Витрина электроники', 'Ремонтный стол', 'Касса и стеллажи']
  }
];
