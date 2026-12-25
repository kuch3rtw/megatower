import type { Game, Point } from '../../entities/shift';

export function tunnelRisk(g: Game, point: Point) {
  return g.passages.blocked(point) ||
    g.guards.some(n => n.inside === g.door10.inside && n.drawsSector(g) && n.sees(g, point));
}
