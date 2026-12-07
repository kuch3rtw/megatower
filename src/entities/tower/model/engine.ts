export const catalog = [{ name: 'Лапшичная', cost: 120, price: 9, color: 0xe8a45c }, { name: 'Аркада', cost: 180, price: 14, color: 0xc878f2 }, { name: 'Кибермаркет', cost: 240, price: 19, color: 0x55e0c3 }];
export type Cell = { x: number; y: number };
export type CounterPlacement = { column: number; row: number; rotated: boolean };
export type FurnitureSprite = 'booth' | 'communal' | 'counter' | 'cyanCabinet' | 'pinkCabinet' | 'dance' | 'display' | 'shelf' | 'planter';
export type Footprint = readonly [column: number, row: number, width: number, depth: number];
export type FurnitureTransfer = {
  name: FurnitureSprite;
  base: Footprint;
  baseStops: Cell[];
  paid?: number;
  placement: CounterPlacement;
};
export type RoomStyle = { finish?: 'industrial'; lighting?: 'warm' | 'cool'; sign?: boolean; decor?: boolean };
export type Shop = Cell & {
  kind: number; level: number; style?: RoomStyle; businessId?: string; businessOrder?: number; bare?: boolean; zone?: 'common' | 'service' | 'legacy'; counterPlacement?: CounterPlacement;
  furniture?: Record<string, CounterPlacement | null>;
  transferredFurniture?: Record<string, FurnitureTransfer>;
};
export type RoomDoor = readonly [Cell, Cell];
export type WallTool = 'wall' | 'door' | 'remove';
export type WallOverrides = Record<string, WallTool>;
export type FloorGrid = { width: number; height: number };
export type FloorLayout = { grid?: FloorGrid; land: Cell[]; shops: Shop[]; corridors: Cell[]; roomDoors?: RoomDoor[]; roomWalls?: WallOverrides };
export type Generator = Cell & { level: number };
export type Game = { cash: number; traffic: number; shops: Shop[]; served: number; day: number; done: string[];
  generator?: Generator; grid?: FloorGrid; land?: Cell[]; corridors?: Cell[]; upperFloors?: FloorLayout[]; roomDoors?: RoomDoor[]; roomWalls?: WallOverrides; wallVersion?: 1 };
export const firstBlock: Cell[] = [{ x: 2, y: 2 }, { x: 3, y: 2 }, { x: 2, y: 3 }, { x: 3, y: 3 }];
const legacyGrid: FloorGrid = { width: 5, height: 5 };
const initialSandboxLots = Array.from({ length: legacyGrid.width * legacyGrid.height }, (_, index) => ({
  x: index % legacyGrid.width + 1, y: Math.floor(index / legacyGrid.width) + 1
}));
export const LAND_COST = 70;
export const CORRIDOR_COST = 25;
export const FLOOR_COST = 200;
export const GENERATOR_COST = 80;
const commonRoomLimit = 2;
export const roomLimit = commonRoomLimit + 1;
export const businessExpansion = { serviceUnlockLevel: 2 };
export const initial = (): Game => ({ cash: 350, traffic: 0, shops: [{ x: 2, y: 2, kind: 0, level: 1 }], served: 0, day: 1, done: [], wallVersion: 1 });
export const sameCell = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;
export const adjacent = (a: Cell, b: Cell) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
export const landFor = (game: Game) => game.land ?? firstBlock;

export const gridFor = (game: Pick<Game, 'grid'>) => game.grid ?? legacyGrid;

function gridContains(grid: FloorGrid, { x, y }: Cell) {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 1 && y >= 1 && x <= grid.width && y <= grid.height;
}

export function resizeFloorGrid(game: Game, grid: FloorGrid) {
  const { width, height } = grid;
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1
    || !Number.isSafeInteger(width * height)) return null;
  if ([...landFor(game), ...game.shops, ...(game.corridors ?? []), ...(game.generator ? [game.generator] : [])].some(cell => !gridContains(grid, cell))) return null;
  const previous = gridFor(game);
  return previous.width === width && previous.height === height ? game : { ...game, grid };
}

export function migrateFloorGrids(game: Game): Game {
  const migrate = (grid: FloorGrid, land: Cell[], occupied: Cell[]) => {
    const cells = [...land];
    let { width, height } = grid;
    for (const cell of [...land, ...occupied]) {
      width = Math.max(width, cell.x);
      height = Math.max(height, cell.y);
    }
    const keys = new Set(land.map(({ x, y }) => `${x}:${y}`));
    for (const { x, y } of occupied) {
      const key = `${x}:${y}`;
      if (!keys.has(key)) {
        keys.add(key);
        cells.push({ x, y });
      }
    }
    return { grid: { width, height }, land: cells };
  };
  return {
    ...game, ...migrate(gridFor(game), landFor(game), [...game.shops, ...(game.corridors ?? [])]),
    upperFloors: game.upperFloors?.map(floor => ({
      ...floor, ...migrate(gridFor(floor), floor.land, [...floor.shops, ...floor.corridors])
    }))
  };
}

export function expansionLots(game: Game) {
  const land = landFor(game);
  const grid = gridFor(game);
  const key = ({ x, y }: Cell) => `${x}:${y}`;
  const occupied = new Set(land.map(key));
  const options = new Map<string, Cell>();
  for (const { x, y } of land) {
    for (const cell of [{ x: x - 1, y }, { x: x + 1, y }, { x, y: y - 1 }, { x, y: y + 1 }]) {
      const id = key(cell);
      if (gridContains(grid, cell) && !occupied.has(id)) options.set(id, cell);
    }
  }
  return [...options.values()];
}

export function gameOnFloor(game: Game, floor: number): Game {
  const layout = game.upperFloors?.[floor - 1];
  return layout ? { ...game, ...layout, generator: undefined, grid: layout.grid, roomDoors: layout.roomDoors, roomWalls: layout.roomWalls } : game;
}

export function saveFloorLayout(game: Game, floor: number, edited: Game): Game {
  if (floor === 0) {
    return edited;
  }
  if (!game.upperFloors?.[floor - 1]) {
    return game;
  }
  return {
    ...edited, generator: game.generator, grid: game.grid, land: game.land, shops: game.shops, corridors: game.corridors, roomDoors: game.roomDoors, roomWalls: game.roomWalls,
    upperFloors: game.upperFloors.map((layout, index) => index === floor - 1
      ? { grid: edited.grid, land: landFor(edited), shops: edited.shops, corridors: edited.corridors ?? [], roomDoors: edited.roomDoors, roomWalls: edited.roomWalls } : layout)
  };
}

export function generatorCapacity(game: Game) {
  return game.generator?.level ?? 1 + (game.upperFloors?.length ?? 0);
}

export function generatorSite(game: Game) {
  return landFor(game).find(cell => isFreeCell(game, cell));
}

export function improveGenerator(game: Game, destination?: Cell): Game {
  if (game.cash < GENERATOR_COST) return game;
  if (destination && (game.generator || !isFreeCell(game, destination))) return game;
  const site = game.generator ?? destination ?? generatorSite(game);
  if (!site) return game;
  const level = generatorCapacity(game) + (game.generator ? 1 : 0);
  return { ...game, cash: game.cash - GENERATOR_COST, generator: { ...site, level } };
}

export function buildFloor(game: Game): Game {
  if (game.cash < FLOOR_COST || generatorCapacity(game) <= 1 + (game.upperFloors?.length ?? 0)) {
    return game;
  }
  const upperFloors = game.upperFloors ?? [];
  const below = gameOnFloor(game, upperFloors.length);
  const land = landFor(below);
  return { ...game, cash: game.cash - FLOOR_COST, upperFloors: [...upperFloors, { grid: { ...gridFor(below) }, land: [...land], shops: [], corridors: [] }] };
}

export const demoBooth = 'demo:booth';

export function sandboxGame(): Game {
  const game = initial();
  return {
    ...game,
    cash: 10000,
    traffic: 12,
    land: initialSandboxLots,
    corridors: [{ x: 3, y: 3 }, { x: 4, y: 3 }, { x: 4, y: 2 }],
    shops: [
      ...game.shops,
      { x: 3, y: 2, kind: 0, level: 1,
        furniture: { 'booth:0:1': null },
        transferredFurniture: {
          [demoBooth]: {
            name: 'booth', base: [0, 1, 2, 2], baseStops: [{ x: 2.25, y: 1.25 }, { x: 2.25, y: 2.75 }],
            placement: { column: 0, row: 1, rotated: false }
          }
        }
      },
      { x: 2, y: 3, kind: 0, level: 1 },
      { x: 5, y: 3, kind: 1, level: 1 },
      { x: 4, y: 1, kind: 2, level: 1 }
    ]
  };
}

export function canExpand(game: Game, cell: Cell) {
  const land = landFor(game);
  return gridContains(gridFor(game), cell) && !land.some(slot => sameCell(slot, cell))
    && land.some(slot => adjacent(slot, cell));
}

export function expand(game: Game, cell: Cell): Game {
  if (game.cash < LAND_COST || !canExpand(game, cell)) {
    return game;
  }
  return { ...game, cash: game.cash - LAND_COST, land: [...landFor(game), cell] };
}

function groupLegacyRooms(shops: Shop[]) {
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

export function groupRooms(shops: Shop[]) {
  const identities = new Map<string, Shop[]>();
  for (const shop of shops) {
    if (!shop.businessId) continue;
    const group = identities.get(shop.businessId) ?? [];
    group.push(shop);
    identities.set(shop.businessId, group);
  }
  const current = [...identities.values()];
  current.forEach(group => group.sort((a, b) => (a.businessOrder ?? 0) - (b.businessOrder ?? 0)));
  const legacy = groupLegacyRooms(shops.filter(shop => !shop.businessId));
  return [...current, ...legacy].sort((a, b) => shops.indexOf(a[0]) - shops.indexOf(b[0]));
}

export function styleBusiness(game: Game, cell: Cell, style: RoomStyle) {
  const group = groupRooms(game.shops).find(rooms => rooms.some(room => sameCell(room, cell)));
  if (!group) return game;
  return { ...game, shops: game.shops.map(room => group.includes(room) ? { ...room, style } : room) };
}

export function businessLevel(rooms: readonly Shop[]) {
  return Math.max(...rooms.map(room => room.level));
}

export function businessUpgradeCost(level: number) {
  return level * 100;
}

export function upgradeBusiness(game: Game, cell: Cell) {
  const rooms = groupRooms(game.shops).find(group => group.some(room => sameCell(room, cell)));
  if (!rooms) return null;
  const level = businessLevel(rooms);
  const cost = businessUpgradeCost(level);
  if (game.cash < cost) return null;
  return {
    ...game, cash: game.cash - cost,
    shops: game.shops.map(room => rooms.includes(room) ? { ...room, level: level + 1 } : room)
  };
}

function nextBusinessId(shops: Shop[], cell: Cell) {
  const prefix = `business:${cell.x}:${cell.y}`;
  const used = new Set(shops.map(shop => shop.businessId));
  let id = prefix;
  let suffix = 1;
  while (used.has(id)) id = `${prefix}:${suffix++}`;
  return id;
}

function identifyBusinesses(shops: Shop[]) {
  if (shops.every(shop => shop.businessId)) return shops;
  const replacements = new Map<Shop, Shop>();
  for (const group of groupLegacyRooms(shops.filter(shop => !shop.businessId))) {
    const businessId = nextBusinessId(shops, group[0]);
    group.forEach((shop, rank) => replacements.set(shop, {
      ...shop, businessId, businessOrder: rank, zone: rank >= commonRoomLimit ? 'legacy' : 'common'
    }));
  }
  return shops.map(shop => replacements.get(shop) ?? shop);
}

export function migrateBusinessZones(game: Game): Game {
  return { ...game, shops: identifyBusinesses(game.shops),
    upperFloors: game.upperFloors?.map(floor => ({ ...floor, shops: identifyBusinesses(floor.shops) })) };
}

export function expansionBusiness(game: Game, cell: Cell, kind: number) {
  const adjacentGroups = groupRooms(game.shops).filter(group => group[0].kind === kind
    && group.length < roomLimit && group.some(room => room.zone !== 'service' && adjacent(room, cell)));
  return adjacentGroups.find(group => group.length < commonRoomLimit)
    ?? adjacentGroups.find(group => group.some(room => room.level >= businessExpansion.serviceUnlockLevel))
    ?? adjacentGroups[0];
}

export const serviceRoomNames = ['Служебная кухня', 'Кабинет аркады', 'Склад кибермаркета'] as const;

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
    upperFloors: game.upperFloors?.map(layout => ({ ...layout, grid: layout.grid, roomDoors: previousDoors(layout.shops) })) };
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
    && !game.corridors?.some(corridor => sameCell(corridor, cell))
    && !(game.generator && sameCell(game.generator, cell));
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
  if (!shop || game.cash < shop.cost || !canOpenRoom(game, { x, y })) return false;
  const group = expansionBusiness(game, { x, y }, kind);
  return !group || group.length < commonRoomLimit || group.some(room => room.level >= businessExpansion.serviceUnlockLevel);
}

export function build(game: Game, x: number, y: number, kind: number): Game {
  if (!canBuild(game, x, y, kind)) {
    return game;
  }
  const shops = identifyBusinesses(game.shops);
  const business = expansionBusiness({ ...game, shops }, { x, y }, kind);
  const businessId = business?.[0].businessId ?? nextBusinessId(shops, { x, y });
  const zone = business?.length === commonRoomLimit ? 'service' : 'common';
  return { ...game, cash: game.cash - catalog[kind].cost, shops: [...shops, { x, y, kind, level: business ? businessLevel(business) : 1, bare: Boolean(business) || kind !== 0, style: business?.[0].style, businessId, businessOrder: business?.length ?? 0, zone }] };
}

export function canMove(game: Game, from: Cell, to: Cell): boolean {
  const shop = shopAt(game, from);
  if (!shop || !isFreeCell(game, to)) return false;
  const group = groupRooms(game.shops).find(rooms => rooms.includes(shop))!;
  if (group.length === 1) return true;
  const moved = group.map(room => room === shop ? { ...room, ...to } : room);
  const shared = moved.filter(room => room.zone !== 'service');
  if (shared.length === 2 && !adjacent(shared[0], shared[1])) return false;
  return moved.every(room => moved.some(neighbor => adjacent(room, neighbor)));
}

export function wallEdgeKey(a: Cell, b: Cell) {
  const axis = a.x === b.x ? 'x' : 'y';
  return `${axis}:${Math.max(a.x, b.x)}:${Math.max(a.y, b.y)}`;
}

export function moveShop(game: Game, from: Cell, to: Cell): Game {
  if (!canMove(game, from, to)) {
    return game;
  }
  const shop = shopAt(game, from);
  const incident = new Set([{ x: from.x + 1, y: from.y }, { x: from.x - 1, y: from.y },
    { x: from.x, y: from.y + 1 }, { x: from.x, y: from.y - 1 }].map(cell => wallEdgeKey(from, cell)));
  const roomWalls = game.roomWalls && Object.fromEntries(Object.entries(game.roomWalls).filter(([key]) => !incident.has(key)));
  return { ...game, roomWalls, shops: game.shops.map(item => item === shop ? { ...item, x: to.x, y: to.y } : item),
    roomDoors: game.roomDoors?.filter(edge => !edge.some(cell => sameCell(cell, from))) };
}

const serviceBonuses: Partial<Record<FurnitureSprite, number>> = {
  booth: 1, communal: 3, pinkCabinet: 4, display: 6
};

export function servicePayment(shop: Shop, equipment?: FurnitureSprite) {
  return catalog[shop.kind].price + (equipment ? serviceBonuses[equipment] ?? 0 : 0);
}

export function earn(g: Game, shop: Shop, equipment?: FurnitureSprite): Game {
  return { ...g, cash: g.cash + servicePayment(shop, equipment), served: g.served + 1 };
}
