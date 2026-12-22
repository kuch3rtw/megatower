import { boundaryDistance, obstacles, wallAt, type Game } from './game';

// First intersection along a unit ray with the same circles and wall as game.ray.
// This is visual only. Recognition still tests Ren's exact position.
export function visibilityDistance(g: Game, dx: number, dy: number, cover = obstacles(g, true)) {
  const { x, y } = g.guard;
  let end = Math.min(g.range, boundaryDistance(g.guard, dx, dy));
  if (dy) {
    const t = (2.5 - y) / dy;
    const at = x + t * dx;
    if (t >= 0 && wallAt(g, at)) end = Math.min(end, t);
  }
  for (const obstacle of cover) {
    const a = obstacle.x - x,
      b = obstacle.y - y;
    const along = a * dx + b * dy;
    const side = a * dy - b * dx;
    const chord = 0.69 ** 2 - side * side;
    if (chord <= 0) continue;
    const half = Math.sqrt(chord);
    if (along + half > 0) end = Math.min(end, along - half);
  }
  return Math.max(0, end);
}
