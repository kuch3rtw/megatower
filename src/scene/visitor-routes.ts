import { groupRooms, sameCell, type Cell, type CounterPlacement, type Game, type Shop } from '../game/engine';
import { canFitFurniture, corridorFurniture, counterFootprint, counterSlots, floorCells, groupCounter, placedFurniture, roomFurniture, type Footprint } from './room-grid';
import type { InteractionSlot } from './interaction-slots';
import { roomEdgeKey, roomEdges } from './room-edges';

const subdivisions = 2;
const steps = floorCells * subdivisions;
const fronts = [[1, 0], [0, 1]] as const;
const directions = [...fronts, [-1, 0], [0, -1]] as const;
type Node = { x: number; y: number; room: Cell; group: Shop[] | undefined };
export type Entry = { at: Cell; outside: Cell; direction: typeof fronts[number] };
export type Visit = { id: string; shop: Shop; path: Cell[]; slot: InteractionSlot };
type Plan = { entry: Entry; visits: Visit[]; approaches: Set<string> };
type FloorPlan = { obstacles: Footprint[]; slots: InteractionSlot[] };
type Quarter = Pick<Game, 'shops' | 'corridors' | 'roomDoors'>;

function key(x: number, y: number) {
  return `${x}:${y}`;
}

function inside([u, v, w, d]: Footprint, column: number, row: number) {
  return column >= u && column < u + w && row >= v && row < v + d;
}

function floorPlan(shop: Shop, rank: number): FloorPlan {
  const furniture = roomFurniture(shop, rank);
  return { obstacles: furniture.map(item => item.footprint), slots: furniture.flatMap(item => item.slots) };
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

export function visitorPlan(game: Quarter, currentEntry?: Entry, publicOnly = false): Plan | null {
  if (!game.shops.length) {
    return null;
  }
  const groups = groupRooms(game.shops);
  const rooms = [...game.shops, ...(game.corridors ?? [])];
  const edges = roomEdges(game);
  const nodes = new Map<string, Node>();
  const destinations: { shop: Shop; node: Node; slot: InteractionSlot }[] = [];

  for (const room of rooms) {
    const group = groups.find(shops => shops.some(shop => shop === room));
    const shop = group?.find(item => item === room);
    const layout = shop && group ? floorPlan(shop, group.indexOf(shop)) : { obstacles: [], slots: [] };
    if (shop?.kind === 0 && group) {
      const counter = groupCounter(group);
      if (counter.shop === shop) {
        layout.obstacles.push(counter.footprint);
        layout.slots.push(...counterSlots(counter.placement));
      }
    }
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
        if (shop) {
          for (const slot of layout.slots) {
            if (Math.floor(slot.approach.x * subdivisions) === x && Math.floor(slot.approach.y * subdivisions) === y) {
              destinations.push({ shop, node, slot });
            }
          }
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
        && edges.get(roomEdgeKey(node.room, { x: node.room.x + dx, y: node.room.y + dy }))?.exterior) {
        const originPenalty = Math.abs(node.room.x - game.shops[0].x) + Math.abs(node.room.y - game.shops[0].y);
        const corridorPriority = node.group ? 0 : -20;
        entries.push({ node, direction, score: originPenalty * 10 + corridorPriority + (along === 5 ? 0 : 1) });
      }
    }
  }
  entries.sort((a, b) => a.score - b.score);
  let best: Plan | null = null;
  let bestCoverage = 0;
  for (const { node, direction } of entries) {
    const [dx, dy] = direction;
    const inside = world(node);
    const at = { x: inside.x + dx * 0.05, y: inside.y + dy * 0.05 };
    if (currentEntry && (!sameCell(at, currentEntry.at) || direction[0] !== currentEntry.direction[0]
      || direction[1] !== currentEntry.direction[1])) {
      continue;
    }
    const routes = new Map<Node, Node | null>([[node, null]]);
    const queue = [node];
    for (const current of queue) {
      for (const [dx, dy] of directions) {
        const next = nodes.get(key(current.x + dx, current.y + dy));
        if (!next || routes.has(next)) {
          continue;
        }
        if (next.room !== current.room) {
          if (publicOnly && current.group && current.group !== next.group
            && (current.group !== node.group || next.group)) {
            continue;
          }
          const edge = edges.get(roomEdgeKey(current.room, next.room));
          const along = ((dx ? current.y - current.room.y * steps : current.x - current.room.x * steps) + 0.5) / subdivisions;
          if (!edge?.open && (!edge?.opening || along < edge.opening.start || along >= edge.opening.end)) {
            continue;
          }
        }
        routes.set(next, current);
        queue.push(next);
      }
    }
    const entry = { at, outside: { x: at.x + dx * 0.26, y: at.y + dy * 0.26 }, direction };
    const accessible = destinations.filter(destination => routes.has(destination.node));
    const visits = accessible.filter(({ slot }) => slot.role === 'visitor').map(({ shop, node: target, slot }): Visit => {
      const path: Cell[] = [];
      for (let step: Node | null = target; step; step = routes.get(step) ?? null) {
        path.push(world(step));
      }
      return { id: key(target.x, target.y), shop, slot: { ...slot, id: `${key(shop.x, shop.y)}:${slot.id}` }, path: compactPath([entry.outside, at, ...path.reverse()]) };
    });
    const coverage = groups.filter(group => visits.some(visit => group.includes(visit.shop))).length;
    if (!best || coverage > bestCoverage || (coverage === bestCoverage && visits.length > best.visits.length)) {
      bestCoverage = coverage;
      best = { entry, visits, approaches: new Set(accessible.map(({ node }) => key(node.x, node.y))) };
    }
    if (accessible.length === destinations.length) {
      break;
    }
  }
  return best?.visits.length ? best : null;
}

export function campaignVisitorPlan(game: Quarter, entry?: Entry) {
  return visitorPlan(game, entry, true) ?? visitorPlan(game, entry);
}

export function preservesPublicAccess(previous: Quarter, next: Quarter, entry?: Entry) {
  const prior = visitorPlan(previous, entry, true);
  const candidate = visitorPlan(next, entry, true);
  if (!candidate) {
    return false;
  }
  const groups = groupRooms(next.shops);
  return groups.every(group => candidate.visits.some(visit => group.includes(visit.shop))
    || group.every(shop => previous.shops.some(old => sameCell(old, shop) && old.kind === shop.kind)
      && !prior?.visits.some(visit => sameCell(visit.shop, shop))));
}

export function sameVisitRoute(a: Visit, b: Visit) {
  return a.id === b.id && a.slot.id === b.slot.id && sameCell(a.slot.anchor, b.slot.anchor) && sameCell(a.shop, b.shop) && a.shop.kind === b.shop.kind
    && a.path.length === b.path.length && a.path.every((point, index) => sameCell(point, b.path[index]));
}

export function projectCounterPlacement<T extends Quarter>(game: T, current: Plan, target: Shop, placement: CounterPlacement): T | null {
  const group = groupRooms(game.shops).find(rooms => rooms.includes(target));
  if (!group || target.kind !== 0) {
    return null;
  }
  const footprint = counterFootprint(placement);
  if (!canFitFurniture(footprint, roomFurniture(target, group.indexOf(target)).map(item => item.footprint))) {
    return null;
  }
  const stops = counterSlots(placement).map(slot => slot.approach);
  if (stops.some(({ x, y }) => x < 0 || x >= floorCells || y < 0 || y >= floorCells)) {
    return null;
  }
  const next = { ...game, shops: game.shops.map(shop => shop === target ? { ...shop, counterPlacement: placement }
    : group.includes(shop) && shop.counterPlacement ? { ...shop, counterPlacement: undefined } : shop) };
  const candidate = visitorPlan(next, current.entry);
  if (!candidate) {
    return null;
  }
  const reachable = candidate.approaches;
  const stopId = (shop: Shop, { x, y }: Cell) => key(shop.x * steps + Math.floor(x * subdivisions), shop.y * steps + Math.floor(y * subdivisions));
  const source = groupCounter(group);
  const oldStops = new Set(counterSlots(source.placement).map(slot => stopId(source.shop, slot.approach)));
  return stops.every(stop => reachable.has(stopId(target, stop)))
    && [...current.approaches].every(id => oldStops.has(id) || reachable.has(id)) ? next : null;
}

export function projectFurniturePlacement<T extends Quarter>(game: T, current: Plan, shop: Shop, id: string,
  placement: CounterPlacement, target = shop, onBlocked?: (reason: string) => void): T | null {
  const groups = groupRooms(game.shops);
  const group = groups.find(items => items.includes(shop));
  const targetGroup = groups.find(items => items.includes(target));
  if (!group || !targetGroup || shop.kind !== target.kind) {
    return null;
  }
  const previous = roomFurniture(shop, group.indexOf(shop)).find(item => item.id === id);
  if (!previous) {
    return null;
  }
  const { name, base, baseStops } = previous;
  const transfer = { name, base, baseStops, placement };
  const moved = placedFurniture(id, transfer);
  const obstacles = roomFurniture(target, targetGroup.indexOf(target))
    .filter(item => target !== shop || item.id !== id).map(item => item.footprint);
  if (target.kind === 0) {
    const counter = groupCounter(targetGroup);
    if (counter.shop === target) {
      obstacles.push(counter.footprint);
    }
  }
  if (!canFitFurniture(moved.footprint, [])) {
    onBlocked?.('Предмет выходит за границы комнаты.');
    return null;
  }
  if (!canFitFurniture(moved.footprint, obstacles)) {
    onBlocked?.('Место занято другой мебелью.');
    return null;
  }
  if (moved.stops.some(({ x, y }) => x < 0 || x >= floorCells || y < 0 || y >= floorCells)) {
    onBlocked?.('Со стороны подхода нет места. Попробуй повернуть предмет.');
    return null;
  }
  const sourceTransfers = { ...shop.transferredFurniture };
  const wasTransferred = Boolean(sourceTransfers[id]);
  const edited = { ...shop };
  let destination = edited;
  if (target === shop) {
    if (wasTransferred) {
      edited.transferredFurniture = { ...sourceTransfers, [id]: transfer };
    } else {
      edited.furniture = { ...shop.furniture, [id]: placement };
    }
  } else {
    if (wasTransferred) {
      delete sourceTransfers[id];
      edited.transferredFurniture = sourceTransfers;
    } else {
      edited.furniture = { ...shop.furniture, [id]: null };
    }
    const incoming = { ...target.transferredFurniture };
    let number = Object.keys(incoming).length + 1;
    while (incoming[`moved:${number}`]) number++;
    incoming[`moved:${number}`] = transfer;
    destination = { ...target, transferredFurniture: incoming };
  }
  const next = { ...game, shops: game.shops.map(item => item === shop ? edited : item === target ? destination : item) };
  const candidate = visitorPlan(next, current.entry);
  if (!candidate) {
    onBlocked?.('Перекрыт проход от входа.');
    return null;
  }
  const reachable = candidate.approaches;
  const stopId = (room: Shop, { x, y }: Cell) => key(room.x * steps + Math.floor(x * subdivisions), room.y * steps + Math.floor(y * subdivisions));
  const replaced = new Set(previous.stops.map(stop => stopId(shop, stop)));
  if (moved.stops.some(stop => !reachable.has(stopId(target, stop)))) {
    onBlocked?.('Посетители не смогут подойти к предмету.');
    return null;
  }
  if ([...current.approaches].some(id => !replaced.has(id) && !reachable.has(id))) {
    onBlocked?.('Предмет перекрывает проход к другому месту обслуживания.');
    return null;
  }
  return next;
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
