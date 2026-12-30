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

// Resume only the very same walk requested by the player. A replacement
// route or a queued interaction must never replay a compound order.
export class WalkMemory<T> {
  private active?: T[];
  private saved?: T[];
  constructor(private readonly cell: (step:T) => Cell) {}

  get canResume() { return !!this.saved; }
  owns(route: readonly T[]) { return this.active === route; }
  clear() { this.active = this.saved = undefined; }
  start(route:T[]) { this.clear(); this.active = route; }

  interrupt(route:T[], pending:boolean, stop:()=>void) {
    const saved = this.owns(route) && route.length && !pending ? route : undefined;
    stop();
    this.active = undefined;
    this.saved = saved;
    return this.canResume;
  }

  resume(pos:Cell, route:Parameters<typeof walkStillOpen>[2]) {
    const saved = this.saved;
    if (!saved || !walkStillOpen(pos, saved.map(this.cell), route)) return;
    this.start(saved);
    return saved;
  }
}

// Grid search starts at an endpoint even when Ren stopped mid-step.
export function walkPrefix(pos:Cell, route:readonly Cell[], append:boolean, transit = false) {
  const partial = !Number.isInteger(pos.x) || !Number.isInteger(pos.y);
  if (!route.length && partial && !transit) return [{x:Math.round(pos.x), y:Math.round(pos.y)}];
  if (append) return route.slice();
  return partial || transit ? route.slice(0,1) : [];
}

// Turning back along the current edge does not require finishing the step.
export function joinWalk(pos:Cell, keep:readonly Cell[], leg:Cell[], append:boolean, transit = false) {
  if (!append && !transit && keep.length && leg.length &&
      Math.hypot(pos.x-leg[0].x, pos.y-leg[0].y) < 1) return leg;
  return [...keep, ...leg];
}
