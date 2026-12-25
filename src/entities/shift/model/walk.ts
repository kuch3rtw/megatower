type Cell = { x:number; y:number };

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
