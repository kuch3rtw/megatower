type Cell = { x:number; y:number };

// Advance at most one edge. The caller handles arrival before a new edge
// starts (doors, noise, pickups). Only actual travel contributes to gait.
export function walkStep(from: Cell, to: Cell, dt: number, speed: number) {
  const dx = to.x - from.x, dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  const distance = Math.min(length, Math.max(0, dt * speed));
  const pos = distance === length ? to : {
    x: from.x + dx * distance / length,
    y: from.y + dy * distance / length,
  };
  return { pos, distance, heading: Math.atan2(dx, dy), arrived: pos.x === to.x && pos.y === to.y };
}

// A stopped character may be halfway along the first edge. Validate the
// original edges, including that one, without silently choosing a detour.
export function walkStillOpen(pos: Cell, steps: readonly Cell[],
  route: (from:Cell,to:Cell) => readonly Cell[] | undefined) {
  let from = pos;
  for (const to of steps) {
    const dx = to.x-from.x, dy = to.y-from.y;
    if (Math.abs(dx)+Math.abs(dy)>1 || (dx && dy)) return false;
    const start = {x:to.x-Math.sign(dx), y:to.y-Math.sign(dy)};
    if (route(start,to)?.length !== 1) return false;
    from = to;
  }
  return steps.length > 0;
}
