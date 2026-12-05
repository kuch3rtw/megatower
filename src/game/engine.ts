export const catalog = [{ name: 'Лапшичная', cost: 120, price: 9, color: 0xe8a45c }, { name: 'Аркада', cost: 180, price: 14, color: 0xc878f2 }, { name: 'Кибермаркет', cost: 240, price: 19, color: 0x55e0c3 }];
export type Cell = { x: number; y: number };
export type CounterPlacement = { column: number; row: number; rotated: boolean };
export type FurnitureSprite = 'booth' | 'communal' | 'counter' | 'cyanCabinet' | 'pinkCabinet' | 'dance' | 'display' | 'shelf' | 'planter';
export type FurnitureTransfer = {
  name: FurnitureSprite;
  base: readonly [number, number, number, number];
  baseStops: Cell[];
  placement: CounterPlacement;
};
export type Shop = Cell & {
  kind: number; level: number; counterPlacement?: CounterPlacement;
  furniture?: Record<string, CounterPlacement | null>;
  transferredFurniture?: Record<string, FurnitureTransfer>;
};
export type RoomDoor = readonly [Cell, Cell];
export type FloorLayout = { land: Cell[]; shops: Shop[]; corridors: Cell[]; roomDoors?: RoomDoor[] };
export type Game = { cash: number; traffic: number; shops: Shop[]; served: number; day: number; done: string[];
  land?: Cell[]; corridors?: Cell[]; upperFloors?: FloorLayout[]; roomDoors?: RoomDoor[]; wallVersion?: 1 };
export const firstBlock: Cell[] = [{ x: 2, y: 2 }, { x: 3, y: 2 }, { x: 2, y: 3 }, { x: 3, y: 3 }];
export const quarterLots = Array.from({ length: 25 }, (_, index) => ({ x: index % 5 + 1, y: Math.floor(index / 5) + 1 }));
export const LAND_COST = 70;
export const CORRIDOR_COST = 25;
export const FLOOR_COST = 200;
export const roomLimit = 3;
export const initial = (): Game => ({ cash: 350, traffic: 0, shops: [{ x: 2, y: 2, kind: 0, level: 1 }], served: 0, day: 1, done: [], wallVersion: 1 });
export const sameCell = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;
export const adjacent = (a: Cell, b: Cell) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
export const landFor = (game: Game) => game.land ?? firstBlock;

export function gameOnFloor(game: Game, floor: number): Game {
  const layout = game.upperFloors?.[floor - 1];
  return layout ? { ...game, ...layout, roomDoors: layout.roomDoors } : game;
}

export function saveFloorLayout(game: Game, floor: number, edited: Game): Game {
  if (floor === 0) {
    return edited;
  }
  if (!game.upperFloors?.[floor - 1]) {
    return game;
  }
  return {
    ...edited, land: game.land, shops: game.shops, corridors: game.corridors, roomDoors: game.roomDoors,
    upperFloors: game.upperFloors.map((layout, index) => index === floor - 1
      ? { land: landFor(edited), shops: edited.shops, corridors: edited.corridors ?? [], roomDoors: edited.roomDoors } : layout)
  };
}

export function buildFloor(game: Game): Game {
  if (game.cash < FLOOR_COST) {
    return game;
  }
  const upperFloors = game.upperFloors ?? [];
  const land = landFor(gameOnFloor(game, upperFloors.length));
  return { ...game, cash: game.cash - FLOOR_COST, upperFloors: [...upperFloors, { land: [...land], shops: [], corridors: [] }] };
}

export function sandboxGame(): Game {
  const game = initial();
  return {
    ...game,
    cash: 10000,
    traffic: 12,
    land: quarterLots,
    corridors: [{ x: 3, y: 3 }, { x: 4, y: 3 }, { x: 4, y: 2 }],
    shops: [
      ...game.shops,
      { x: 3, y: 2, kind: 0, level: 1 },
      { x: 2, y: 3, kind: 0, level: 1 },
      { x: 5, y: 3, kind: 1, level: 1 },
      { x: 4, y: 1, kind: 2, level: 1 }
    ]
  };
}

export function canExpand(game: Game, cell: Cell) {
  const land = landFor(game);
  return quarterLots.some(lot => sameCell(lot, cell)) && !land.some(slot => sameCell(slot, cell))
    && land.some(slot => adjacent(slot, cell));
}

export function expand(game: Game, cell: Cell): Game {
  if (game.cash < LAND_COST || !canExpand(game, cell)) {
    return game;
  }
  return { ...game, cash: game.cash - LAND_COST, land: [...landFor(game), cell] };
}

export function groupRooms(shops: Shop[]) {
  const groups: Shop[][] = [];
  for (const shop of shops) {
    const neighbors = groups.filter(group => group.length < roomLimit && group[0].kind === shop.kind
      && group.some(room => adjacent(room, shop)));
    if (neighbors.length === 0) {
      groups.push([shop]);
    } else {
      const [first, ...others] = neighbors;
      first.push(shop);
      for (const group of others) {
        if (first.length + group.length <= roomLimit) {
          first.push(...group);
          groups.splice(groups.indexOf(group), 1);
        }
      }
    }
  }
  return groups;
}

export function migrateRoomDoors(game: Game): Game {
  if (game.wallVersion === 1) {
    return game;
  }
  function previousDoors(shops: Shop[]) {
    const groups = groupRooms(shops);
    return shops.flatMap((shop, index) => shops.slice(index + 1)
      .filter(other => adjacent(shop, other) && !groups.some(group => group.includes(shop) && group.includes(other)))
      .map(other => [{ x: shop.x, y: shop.y }, { x: other.x, y: other.y }] as const));
  }
  return { ...game, wallVersion: 1, roomDoors: previousDoors(game.shops),
    upperFloors: game.upperFloors?.map(layout => ({ ...layout, roomDoors: previousDoors(layout.shops) })) };
}

export function roomRoute(rooms: Cell[], start: Cell, target: Cell): Cell[] {
  const queue = [[start]];
  const seen = new Set([start]);
  for (const route of queue) {
    const last = route[route.length - 1];
    if (sameCell(last, target)) {
      return route;
    }
    for (const room of rooms) {
      if (!seen.has(room) && adjacent(last, room)) {
        seen.add(room);
        queue.push([...route, room]);
      }
    }
  }
  return [target];
}

export function shopAt(game: Game, { x, y }: Cell) {
  return game.shops.find(shop => shop.x === x && shop.y === y);
}

function isFreeCell(game: Game, cell: Cell) {
  return landFor(game).some(slot => sameCell(slot, cell)) && !shopAt(game, cell)
    && !game.corridors?.some(corridor => sameCell(corridor, cell));
}

export function canOpenRoom(game: Game, cell: Cell) {
  const occupied = [...game.shops, ...(game.corridors ?? [])];
  return isFreeCell(game, cell)
    && (occupied.length ? occupied.some(room => adjacent(room, cell)) : sameCell(firstBlock[0], cell));
}

export function buildCorridor(game: Game, cell: Cell): Game {
  if (game.cash < CORRIDOR_COST || !canOpenRoom(game, cell)) {
    return game;
  }
  return { ...game, cash: game.cash - CORRIDOR_COST, corridors: [...(game.corridors ?? []), cell] };
}

export function canBuild(game: Game, x: number, y: number, kind: number): boolean {
  const shop = catalog[kind];
  return Boolean(shop) && game.cash >= shop.cost && canOpenRoom(game, { x, y });
}

export function build(game: Game, x: number, y: number, kind: number): Game {
  if (!canBuild(game, x, y, kind)) {
    return game;
  }
  return { ...game, cash: game.cash - catalog[kind].cost, shops: [...game.shops, { x, y, kind, level: 1 }] };
}

export function canMove(game: Game, from: Cell, to: Cell): boolean {
  return Boolean(shopAt(game, from)) && isFreeCell(game, to);
}

export function moveShop(game: Game, from: Cell, to: Cell): Game {
  if (!canMove(game, from, to)) {
    return game;
  }
  const shop = shopAt(game, from);
  return { ...game, shops: game.shops.map(item => item === shop ? { ...item, x: to.x, y: to.y } : item),
    roomDoors: game.roomDoors?.filter(edge => !edge.some(cell => sameCell(cell, from))) };
}

export function earn(g: Game, s: Shop): Game { return { ...g, cash: g.cash + catalog[s.kind].price * s.level, served: g.served + 1 }; }
