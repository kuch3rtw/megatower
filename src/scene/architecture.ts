import { type Game, type WallTool } from '../game/engine';
import { roomEdges } from './room-edges';
import { campaignVisitorPlan, hasClearOpening, preservesPublicAccess, visitorPlan } from './visitor-routes';

export function projectWallEdit(game: Game, key: string, tool: WallTool, groundFloor: boolean) {
  const edge = roomEdges(game).get(key);
  if (!edge || edge.exterior || edge.serviceEntrance || edge.override === tool) return null;
  if ((tool === 'wall' && !edge.open && !edge.opening) || (tool === 'remove' && edge.open)
    || (tool === 'door' && edge.opening)) return null;

  const next = { ...game, roomWalls: { ...game.roomWalls, [key]: tool } };
  const proposed = roomEdges(next).get(key)!;
  if (tool === 'door' && !hasClearOpening(next, proposed)) return null;
  const entry = groundFloor ? campaignVisitorPlan(game)?.entry : undefined;
  if (groundFloor) {
    if (!preservesPublicAccess(game, next, entry)) return null;
    const before = visitorPlan(game, entry, true);
    const after = visitorPlan(next, entry, true);
    if (before && [...before.approaches].some(id => !after?.approaches.has(id))) return null;
  }
  return next;
}
