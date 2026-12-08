import {
  build, canBuild, canMove, catalog,
  expansionBusiness, gameOnFloor, moveShop, preservesPublicAccess, sameCell, shopAt,
  type Cell, type Entry, type Game
} from '../../../entities/tower';

import { canBuildStoryVenue, canSpendOnDevelopment, type StoryGame } from '../../../features/story';
import { developmentTools } from './constants';
import type { GameStore, PlacementOrder } from './types';

export function placementSpec(game: Game, order: PlacementOrder | null) {
  if (!order) return null;
  if (order.type === 'build') return catalog[order.kind];
  if (order.type === 'move') {
    const source = shopAt(game, order.from);
    return source ? catalog[source.kind] : null;
  }
  return developmentTools[order.type];
}

export function canPlace(game: StoryGame, order: PlacementOrder, cell: Cell, entrance?: Cell) {
  if (entrance && order.type !== 'expand' && sameCell(entrance, cell)) return false;
  if (order.type === 'build') {
    return canBuildStoryVenue(game, order.kind) && canBuild(game, cell.x, cell.y, order.kind)
      && (!game.story || !game.shops.length || Boolean(expansionBusiness(game, cell, order.kind)));
  }
  if (order.type === 'move') return canMove(game, order.from, cell);
  return developmentTools[order.type].canTarget(game, cell);
}

function projectPlacement(game: Game, order: PlacementOrder, destination: Cell): Game {
  if (order.type === 'build') return build(game, destination.x, destination.y, order.kind);
  if (order.type === 'move') return moveShop(game, order.from, destination);
  return developmentTools[order.type].project(game, destination);
}

type PlacementSession = Pick<GameStore, 'game' | 'floor' | 'ready' | 'resetting' | 'order' | 'reservedEntrance' | 'shift'>;
type PlacementFailure = 'unavailable' | 'blocked' | 'disconnected';
type PlacementResult =
  | { valid: true; next: Game; color: number }
  | { valid: false; reason: PlacementFailure; next?: Game };

export function assessPlacement(session: PlacementSession, order: PlacementOrder, destination: Cell): PlacementResult {
  const { game, floor, ready, resetting, reservedEntrance, shift } = session;
  const development = order.type === 'build' || order.type === 'move' ? null : developmentTools[order.type];
  if (!ready || resetting || shift?.singleVisit || game.story?.active
    || (order.type === 'build' && game.story && floor !== 0)
    || (development?.groundOnly && floor !== 0)
    || (development && !canSpendOnDevelopment(game))) {
    return { valid: false, reason: 'blocked' };
  }

  const viewed = gameOnFloor(game, floor);
  const spec = placementSpec(viewed, order);
  if (!spec || !canPlace(viewed, order, destination, floor === 0 ? reservedEntrance : undefined)) {
    return { valid: false, reason: 'unavailable' };
  }

  const next = projectPlacement(viewed, order, destination);
  if (next === viewed) return { valid: false, reason: 'unavailable' };
  if (floor === 0 && (development?.requiresPublicAccess ?? true) && !preservesPublicAccess(viewed, next, shift?.entry)) {
    return { valid: false, reason: 'disconnected', next };
  }
  return { valid: true, next, color: spec.color };
}

// React and Phaser read the same assessment for the selected cell.
const selectedPlacements = new WeakMap<PlacementOrder, { session: Omit<PlacementSession, 'order'>; result: PlacementResult }>();

export function selectedPlacement(session: PlacementSession): PlacementResult | null {
  const { order } = session;
  if (!order?.destination) return null;

  const cached = selectedPlacements.get(order);
  if (cached) {
    const { session: previous, result } = cached;
    if (previous.game === session.game && previous.floor === session.floor
      && previous.ready === session.ready && previous.resetting === session.resetting
      && previous.reservedEntrance === session.reservedEntrance && previous.shift === session.shift) {
      return result;
    }
  }

  const result = assessPlacement(session, order, order.destination);
  const { game, floor, ready, resetting, reservedEntrance, shift } = session;
  selectedPlacements.set(order, { session: { game, floor, ready, resetting, reservedEntrance, shift }, result });
  return result;
}
