import { rooms } from './architecture.json';
import type { Point } from './world';

export type Room = keyof typeof rooms;
type Axis = 'x' | 'y';
type Edge = { axis: Axis; line: number; from: number; to: number };
type Step = (from: Point, to: Point) => boolean;
type Layout = {
  floor: number[][];
  coverShape: string;
  high: number[][];
  low: number[][];
  stock: (Point & { count?: number })[];
  rail?: { axis: string; line: number; from: number; to: number; jump: number };
};

export function railing({ axis, line, from, to, jump }: NonNullable<Layout['rail']>) {
  if (axis !== 'x' && axis !== 'y') throw Error('Invalid rail axis');
  if (jump <= from || jump >= to) throw Error('Jump outside rail');
  const point = (u: number, offset = 0) =>
    axis === 'x' ? { x: line + offset, y: u } : { x: u, y: line + offset };
  return {
    axis: axis as Axis, line, from, to,
    ends: [point(from), point(to)],
    center: point((from + to) / 2),
    jump: point(jump),
    landings: [point(jump, .5), point(jump, -.5)],
  };
}

export const dirs = [{ x: 0, y: -1 }, { x: -1, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }];
export function crossing(a: Point, b: Point, axis: Axis, line: number) {
  const f = (line - a[axis]) / (b[axis] - a[axis]);
  const other = axis === 'x' ? 'y' : 'x';
  return f >= 0 && f <= 1 ? a[other] + (b[other] - a[other]) * f : Infinity;
}

function cells(rectangles: number[][]) {
  const result: Point[] = [];
  for (const [left, right, back, front] of rectangles) {
    for (let x = left; x <= right; x++)
      for (let y = back; y <= front; y++) result.push({ x, y });
  }
  return result;
}

export function findPath(from: Point, to: Point, canStep: Step) {
  const queue = [{ p: from, steps: [] as Point[] }];
  const seen = new Set([key(from)]);
  for (const { p, steps } of queue) {
    if (p.x === to.x && p.y === to.y) return steps;
    for (const d of dirs) {
      const t = { x: p.x + d.x, y: p.y + d.y };
      const k = key(t);
      if (seen.has(k) || !canStep(p, t)) continue;
      seen.add(k);
      queue.push({ p: t, steps: [...steps, t] });
    }
  }
}

const key = (p: Point) => p.x + ',' + p.y;

// A floor is the union of inclusive cell rectangles. Only exposed edges
// contribute to vision, so authoring an alcove requires no second outline.
export class RoomLayout {
  readonly high: Point[];
  readonly blocks: Point[];
  readonly min: number;
  readonly max: number;
  readonly tiles: Point[];
  private edges: Edge[] = [];
  readonly rail?: ReturnType<typeof railing>;
  private occupied: Set<string>;

  constructor(private plan: Layout) {
    const floor = new Map(cells(plan.floor).map(p => [key(p), p]));
    this.tiles = [...floor.values()];
    const axes = this.tiles.flatMap(p => [p.x, p.y]);
    this.min = Math.min(...axes);
    this.max = Math.max(...axes);
    this.high = cells(plan.high);
    this.blocks = cells(plan.low);
    for (const {x, y, count} of plan.stock) {
      ((count ?? 1) > 1 ? this.high : this.blocks).push({x, y});
    }
    this.blocks.push(...this.high);
    this.occupied = new Set(this.blocks.map(key));
    if (plan.rail) this.rail = railing(plan.rail);
    for (const {x,y} of this.tiles) for (const d of dirs) {
      if (floor.has(key({ x: x + d.x, y: y + d.y }))) continue;
      const along = d.x ? y : x;
      this.edges.push({ axis: d.x ? 'x' : 'y', line: d.x ? x + d.x/2 : y + d.y/2,
        from: along - .5, to: along + .5 });
    }
  }

  contains({x, y}: Point, margin = 0) {
    return this.plan.floor.some(([l,r,t,b]) => x >= l-margin && x <= r+margin && y >= t-margin && y <= b+margin);
  }

  open(p: Point) {
    return this.contains(p) && !this.occupied.has(key(p));
  }

  crossesRail(a: Point, b: Point) {
    if (!this.rail) return false;
    const { axis, line, from, to } = this.rail;
    const at = crossing(a, b, axis, line);
    return at >= from && at <= to;
  }

  canStep(a: Point, b: Point, blocked?: Step) {
    return this.open(b) && !this.crossesRail(a, b) && !blocked?.(a,b);
  }

  route(from: Point, to: Point, blocked?: Step) {
    if (!this.open(to)) return;
    return findPath(from, to, (a,b) => this.canStep(a, b, blocked));
  }

  boundary(a: Point, dx: number, dy: number) {
    let end = Infinity;
    for (const edge of this.edges) {
      const vertical = edge.axis === 'x';
      const t = (edge.line - a[edge.axis]) / (vertical ? dx : dy);
      if (!(t > 0 && t < end)) continue;
      const u = vertical ? a.y + t * dy : a.x + t * dx;
      if (u >= edge.from && u <= edge.to) end = t;
    }
    return end;
  }

  // First hit of a unit ray. Packed racks fill their cells, while free
  // standing props on the warehouse floor keep their rounded corners.
  distance(a: Point, dx: number, dy: number, cover: Point[], ignore?: Point, walls = true) {
    let end = walls ? this.boundary(a, dx, dy) : Infinity;
    for (const p of cover) {
      if (p === ignore || (ignore && p.x === ignore.x && p.y === ignore.y)) continue;
      const x = p.x - a.x, y = p.y - a.y;
      if (this.plan.coverShape === 'round') {
        const along = x * dx + y * dy;
        const chord = .69 ** 2 - (x * dy - y * dx) ** 2;
        if (chord <= 0) continue;
        const half = Math.sqrt(chord);
        if (along + half > 0) end = Math.min(end, along - half);
      } else {
        if ((!dx && Math.abs(x) > .5) || (!dy && Math.abs(y) > .5)) continue;
        const nearX = dx ? (x - Math.sign(dx)*.5)/dx : -Infinity;
        const nearY = dy ? (y - Math.sign(dy)*.5)/dy : -Infinity;
        const farX = dx ? (x + Math.sign(dx)*.5)/dx : Infinity;
        const farY = dy ? (y + Math.sign(dy)*.5)/dy : Infinity;
        const near = Math.max(0, nearX, nearY);
        if (near <= Math.min(farX, farY)) end = Math.min(end, near);
      }
    }
    return Math.max(0, end);
  }
}

export const hall = new RoomLayout(rooms.hall);
export const bay = new RoomLayout(rooms.bay);
