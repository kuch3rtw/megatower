import {
  build, buildCorridor, canBuild, canExpand, canMove, canOpenRoom, catalog, CORRIDOR_COST, expand,
  GENERATOR_COST, improveGenerator, LAND_COST, moveShop, preservesPublicAccess, sameCell, shopAt,
  type Cell, type Entry, type Game
} from '../../../entities/tower';

export const developmentTools = {
  generator: { name: 'Генераторная', cost: GENERATOR_COST, color: 0xf6c776 },
  corridor: { name: 'Коридор', cost: CORRIDOR_COST, color: 0x7ef1ca },
  expand: { name: 'Участок', cost: LAND_COST, color: 0xf3cb85 }
};
export type DevelopmentTool = keyof typeof developmentTools;
export type PlacementOrder = ({ type: 'build'; kind: number } | { type: 'move'; from: Cell } | { type: DevelopmentTool }) & {
  destination: Cell | null;
};

function placementKind(game: Game, order: PlacementOrder | null) {
  if (!order) {
    return null;
  }
  return order.type === 'build' ? order.kind : order.type === 'move' ? shopAt(game, order.from)?.kind ?? null : null;
}

export function placementSpec(game: Game, order: PlacementOrder | null) {
  if (order?.type === 'generator' || order?.type === 'corridor' || order?.type === 'expand') {
    return developmentTools[order.type];
  }
  const kind = placementKind(game, order);
  return kind === null ? null : catalog[kind];
}

export function canPlace(game: Game, order: PlacementOrder, cell: Cell, entrance?: Cell) {
  if (entrance && order.type !== 'expand' && sameCell(entrance, cell)) {
    return false;
  }
  switch (order.type) {
    case 'generator': return improveGenerator(game, cell) !== game;
    case 'build': return canBuild(game, cell.x, cell.y, order.kind);
    case 'move': return canMove(game, order.from, cell);
    case 'expand': return game.cash >= LAND_COST && canExpand(game, cell);
    case 'corridor': return game.cash >= CORRIDOR_COST && canOpenRoom(game, cell);
  }
}

export function projectPlacement(game: Game, order: PlacementOrder, destination: Cell): Game {
  switch (order.type) {
    case 'generator': return improveGenerator(game, destination);
    case 'build': return build(game, destination.x, destination.y, order.kind);
    case 'move': return moveShop(game, order.from, destination);
    case 'expand': return expand(game, destination);
    case 'corridor': return buildCorridor(game, destination);
  }
}

export function keepsPlacementConnected(game: Game, order: PlacementOrder, cell: Cell, entry?: Entry) {
  return order.type === 'expand' || preservesPublicAccess(game, projectPlacement(game, order, cell), entry);
}
