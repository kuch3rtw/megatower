import { groupRooms, type Cell, type Game, type Shop } from '../game/engine';
import { corridorFurniture, floorCells, interiors, type Footprint } from './room-grid';

const subdivisions = 2;
const steps = floorCells * subdivisions;
const fronts = [[1, 0], [0, 1]] as const;
const directions = [...fronts, [-1, 0], [0, -1]] as const;
type Node = { x: number; y: number; room: Cell; group: Shop[] | undefined };
export type Entry = { at: Cell; outside: Cell; direction: typeof fronts[number] };
export type Visit = { id: string; shop: Shop; path: Cell[] };
type Plan = { entry: Entry; visits: Visit[] };

function key(x: number, y: number) {
  return `${x}:${y}`;
}

function inside([u, v, w, d]: Footprint, column: number, row: number) {
  return column >= u && column < u + w && row >= v && row < v + d;
}

function floorPlan(shop: Shop, rank: number): { obstacles: Footprint[]; stops: Cell[] } {
  switch (shop.kind) {
    case 0:
      if (rank === 0) {
        return {
          obstacles: [[0.55, 1, 1.8, 3]],
          stops: [{ x: 2.75, y: 1.25 }, { x: 2.75, y: 2.75 }, { x: 2.75, y: 3.75 }]
        };
      }
      if (rank === 2) {
        return {
          obstacles: [interiors.communal.furnished, interiors.communal.planter],
          stops: [{ x: 1.75, y: 2.75 }, { x: 3.25, y: 2.75 }]
        };
      }
      return {
        obstacles: [[0.10, 1.13, 1.8, 1.74], [3.1, 1.13, 1.8, 1.74], [4, 4, 1, 1]],
        stops: [{ x: 2.25, y: 1.75 }, { x: 2.75, y: 2.75 }]
      };
    case 1:
      return {
        obstacles: [...interiors.arcade.cabinets, interiors.arcade.stage],
        stops: [{ x: 1.75, y: 1.25 }, { x: 3.75, y: 1.25 }, { x: 2.75, y: 2.75 }]
      };
    default:
      return {
        obstacles: [interiors.market.shelf, interiors.market.display, interiors.market.planter],
        stops: [{ x: 1.25, y: 2.25 }, { x: 2.75, y: 3.25 }]
      };
  }
}

function world(node: Node): Cell {
  return { x: (node.x + 0.5) / steps - 0.5, y: (node.y + 0.5) / steps - 0.5 };
}

function compactPath(path: Cell[]): Cell[] {
  return path.filter((point, index) => {
    if (index === 0 || index === path.length - 1) {
      return true;
    }
    const before = path[index - 1];
    const after = path[index + 1];
    return (before.x !== point.x || after.x !== point.x) && (before.y !== point.y || after.y !== point.y);
  });
}

export function visitorPlan(game: Pick<Game, 'shops' | 'corridors'>): Plan | null {
  if (!game.shops.length) {
    return null;
  }
  const groups = groupRooms(game.shops);
  const rooms = [...game.shops, ...(game.corridors ?? [])];
  const occupiedCells = new Set(rooms.map(room => key(room.x, room.y)));
  const nodes = new Map<string, Node>();
  const destinations: { shop: Shop; node: Node }[] = [];

  for (const room of rooms) {
    const group = groups.find(shops => shops.some(shop => shop === room));
    const shop = group?.find(item => item === room);
    const layout = shop && group ? floorPlan(shop, group.indexOf(shop)) : { obstacles: [], stops: [] };
    if (!shop) {
      const { bench, planter } = corridorFurniture(room, rooms);
      layout.obstacles.push(planter);
      if (bench) {
        layout.obstacles.push(bench.bench);
      }
    }
    for (let x = 0; x < steps; x++) {
      for (let y = 0; y < steps; y++) {
        if (layout.obstacles.some(obstacle => inside(obstacle, (x + 0.5) / subdivisions, (y + 0.5) / subdivisions))) {
          continue;
        }
        const node = { x: room.x * steps + x, y: room.y * steps + y, room, group };
        nodes.set(key(node.x, node.y), node);
        if (shop && layout.stops.some(stop => Math.floor(stop.x * subdivisions) === x && Math.floor(stop.y * subdivisions) === y)) {
          destinations.push({ shop, node });
        }
      }
    }
  }

  const entries = [];
  for (const node of nodes.values()) {
    const localX = node.x - node.room.x * steps;
    const localY = node.y - node.room.y * steps;
    for (const direction of fronts) {
      const [dx, dy] = direction;
      const along = dx ? localY : localX;
      if ((dx ? localX : localY) === steps - 1 && (along === 4 || along === 5)
        && !occupiedCells.has(key(node.room.x + dx, node.room.y + dy))) {
        const originPenalty = Math.abs(node.room.x - game.shops[0].x) + Math.abs(node.room.y - game.shops[0].y);
        const corridorPriority = node.group ? 0 : -20;
        entries.push({ node, direction, score: originPenalty * 10 + corridorPriority + (along === 5 ? 0 : 1) });
      }
    }
  }
  entries.sort((a, b) => a.score - b.score);
  let best: Plan | null = null;
  for (const { node, direction } of entries) {
    const routes = new Map<Node, Node | null>([[node, null]]);
    const queue = [node];
    for (const current of queue) {
      for (const [dx, dy] of directions) {
        const next = nodes.get(key(current.x + dx, current.y + dy));
        if (!next || routes.has(next)) {
          continue;
        }
        if (next.room !== current.room && (!next.group || next.group !== current.group)) {
          const along = dx ? current.y - current.room.y * steps : current.x - current.room.x * steps;
          if (along < 2 || along > 7) {
            continue;
          }
        }
        routes.set(next, current);
        queue.push(next);
      }
    }
    const [dx, dy] = direction;
    const inside = world(node);
    const at = { x: inside.x + dx * 0.05, y: inside.y + dy * 0.05 };
    const entry = { at, outside: { x: at.x + dx * 0.26, y: at.y + dy * 0.26 }, direction };
    const visits = destinations.filter(destination => routes.has(destination.node)).map(({ shop, node: target }): Visit => {
      const path: Cell[] = [];
      for (let step: Node | null = target; step; step = routes.get(step) ?? null) {
        path.push(world(step));
      }
      return { id: key(target.x, target.y), shop, path: compactPath([entry.outside, at, ...path.reverse()]) };
    });
    if (!best || visits.length > best.visits.length) {
      best = { entry, visits };
    }
    if (visits.length === destinations.length) {
      break;
    }
  }
  return best?.visits.length ? best : null;
}

export function chooseVisit(visits: Visit[], occupied: ReadonlySet<string>, sequence: number) {
  const options = visits.filter(visit => !occupied.has(visit.id));
  const types = [...new Set(visits.map(visit => visit.shop.kind))];
  for (let i = 0; i < types.length; i++) {
    const kind = types[(sequence + i) % types.length];
    const available = options.filter(visit => visit.shop.kind === kind);
    if (available.length) {
      return available[Math.floor(sequence / types.length) % available.length];
    }
  }
  return undefined;
}
