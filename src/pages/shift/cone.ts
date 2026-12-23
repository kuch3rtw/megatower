import type { Guard } from './guard';
import { obstacles, steam, wallAt, type Game } from './game';
import { bay, hall } from './rooms';

// The same static geometry clips the floor overlay and the actual line of sight.
// Dynamic barriers depend on the current room and game state.
export function visibilityDistance(g: Game, dx: number, dy: number, cover?: ReturnType<typeof obstacles>,
  guard: Guard = g.patrolGuard) {
  const { x, y } = guard.pos;
  const room = guard.inside ? bay : hall;
  const props = cover ?? (guard.inside ? (g.quiet ? bay.blocks : bay.high) : obstacles(g, true));
  let end = Math.min(guard.rangeFor(g), room.distance(guard.pos, dx, dy, props));
  if (guard.inside) {
    if (g.steamLeft && dx) {
      const t = (steam.x - x) / dx, at = y + t*dy;
      if (t >= 0 && at >= steam.from && at <= steam.to) end = Math.min(end, Math.max(.75, t));
    }
  } else if (dy) {
    const t = (2.5 - y) / dy;
    if (t >= 0 && wallAt(g, x + t * dx)) end = Math.min(end, t);
  }
  return end;
}
