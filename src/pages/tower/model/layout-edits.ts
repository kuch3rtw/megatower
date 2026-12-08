import {
  catalog, gameOnFloor, projectCounterPlacement, projectFurniturePlacement, projectWallEdit, roomEdges, shopAt, visitorPlan,
  type Game, type WallTool
} from '../../../entities/tower';
import { canBuyStoryFurniture, hasStoryUnlock, projectStoryFurniturePurchase } from '../../../features/story';
import type { FurnitureEdit, GameStore } from './types';

type LayoutSession = Pick<GameStore, 'game' | 'floor' | 'ready' | 'order' | 'running' | 'resetting'>;

export function assessWallEdit(session: Pick<LayoutSession, 'game' | 'floor' | 'resetting' | 'running'>, key: string, tool: WallTool) {
  const { floor, resetting, running } = session;
  if (resetting || (running && floor === 0)) return null;

  const game = gameOnFloor(session.game, floor);
  const next = projectWallEdit(game, key, tool, floor === 0);
  const edge = next && roomEdges(game).get(key);
  return next && edge ? { next, edge } : null;
}

const furniturePlans = new WeakMap<Game, { floor: number; plan: ReturnType<typeof visitorPlan> }>();

function furniturePlan(saved: Game, floor: number, viewed: Game) {
  const cached = furniturePlans.get(saved);
  if (cached?.floor === floor) return cached.plan;

  const plan = visitorPlan(viewed);
  furniturePlans.set(saved, { floor, plan });
  return plan;
}

export function assessFurnitureEdit(session: LayoutSession, edit: FurnitureEdit) {
  const { game: saved, floor, ready, running, order, resetting } = session;
  const { source: sourceCell, room, placement, id, name, purchase } = edit;
  if (!ready || (running && floor === 0) || order || resetting || saved.story?.active) {
    return { next: null, reason: 'Редактирование сейчас недоступно.' };
  }

  const game = gameOnFloor(saved, floor);
  const shop = shopAt(game, room);
  const source = shopAt(game, sourceCell);
  if (!shop || !source || shop.kind !== source.kind) return { next: null, reason: 'Выбери комнату того же типа.' };
  if ((catalog[shop.kind].id === 'ramen' && !hasStoryUnlock(saved, 'ramen-furniture'))
    || (purchase && !canBuyStoryFurniture(saved, shop.kind, name))) {
    return { next: null, reason: 'Этот предмет пока недоступен.' };
  }

  const current = furniturePlan(saved, floor, game);
  let reason = 'Для этого положения нет доступного прохода.';
  if (!current) return { next: null, reason };
  const next = purchase ? projectStoryFurniturePurchase(game, shop, name, placement)
    : name === 'counter' ? projectCounterPlacement(game, current, shop, placement)
    : projectFurniturePlacement(game, current, source, id, placement, shop, message => { reason = message; });
  return { next, reason };
}
