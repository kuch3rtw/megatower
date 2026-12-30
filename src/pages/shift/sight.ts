import { sightCells } from '../../shared/ren/sight-cells';
import { bay, hall, movingProp, type Game } from '../../entities/shift';

const warehouse = hall.tiles.filter(p => hall.open(p));
const receiving = bay.tiles.filter(p => bay.open(p));

// Sample the same sight check used by recognition, at each possible stopping point.
export function visibleCells(g: Game, inside: boolean) {
  const tiles = inside ? receiving : warehouse;
  const guards = g.guards.filter(n => n.inside === inside && n.drawsSector(g));
  return sightCells(tiles, guards, p => inside || !movingProp(g,p),
    (npc,p) => npc.sees(g,p), npc => npc.aiming(g) || !!(npc.pursuit && !npc.pursuit.lost));
}
