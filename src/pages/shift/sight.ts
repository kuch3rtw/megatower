import { bay, hall, movingProp, type Game, type Point } from '../../entities/shift';

const warehouse = hall.tiles.filter(p => hall.open(p));
const receiving = bay.tiles.filter(p => bay.open(p));

// Sample the same sight check used by recognition, at each possible stopping point.
export function visibleCells(g: Game, inside: boolean) {
  const tiles = inside ? receiving : warehouse;
  const guards = g.guards.filter(n => n.inside === inside && n.drawsSector(g));
  const result: { index: number; p: Point; high: boolean }[] = [];
  if (!guards.length) return result;
  for (const [index, p] of tiles.entries()) {
    if (!inside && movingProp(g, p)) continue;
    let visible = false, high = false;
    for (const npc of guards) {
      if (!npc.sees(g, p)) continue;
      visible = true;
      if (npc.aiming(g) || (npc.pursuit && !npc.pursuit.lost)) {
        high = true;
        break;
      }
    }
    if (visible) result.push({ index, p, high });
  }
  return result;
}
