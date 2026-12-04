import type { Cell } from '../game/engine';
import { roomWorld, type Footprint } from './room-grid';

export type GroundBounds = { minX: number; minY: number; maxX: number; maxY: number };

export function groundBounds(room: Cell, [u, v, w, d]: Footprint): GroundBounds {
  const start = roomWorld(room, u, v);
  const end = roomWorld(room, u + w, v + d);
  return { minX: start.x, minY: start.y, maxX: end.x, maxY: end.y };
}

function centreDepth(bounds: GroundBounds) {
  return (bounds.minX + bounds.maxX + bounds.minY + bounds.maxY) / 2;
}

// Two objects overlap visually along a diagonal. A gap on either ground axis
// tells us which one is behind, even if a long object has a lower screen centre.
export function occlusion(a: GroundBounds, b: GroundBounds) {
  const edgeTolerance = 0.00001;
  const artOverhang = 0.12;
  if (a.maxX - a.minY + artOverhang < b.minX - b.maxY ||
    b.maxX - b.minY + artOverhang < a.minX - a.maxY) {
    return 0;
  }
  const aBehind = a.maxX <= b.minX + edgeTolerance || a.maxY <= b.minY + edgeTolerance;
  const bBehind = b.maxX <= a.minX + edgeTolerance || b.maxY <= a.minY + edgeTolerance;
  return Number(bBehind) - Number(aBehind);
}

export function orderByOcclusion<T extends { bounds: GroundBounds }>(objects: T[]) {
  const pending = objects.map(object => ({ object, before: 0, after: [] as number[] })).sort((a, b) => {
    const first = a.object.bounds;
    const second = b.object.bounds;
    return centreDepth(first) - centreDepth(second) || first.minX - second.minX || first.maxX - second.maxX;
  });
  for (let i = 0; i < pending.length; i++) {
    for (let j = i + 1; j < pending.length; j++) {
      const relation = occlusion(pending[i].object.bounds, pending[j].object.bounds);
      if (relation) {
        const [back, front] = relation < 0 ? [i, j] : [j, i];
        pending[back].after.push(front);
        pending[front].before++;
      }
    }
  }
  const remaining = new Set(pending.keys());
  const ordered: T[] = [];
  while (remaining.size) {
    // Intersecting silhouettes can form a cycle. Keep their ground-centre order
    // when an entire group has no unblocked object.
    let next = remaining.values().next().value!;
    for (const index of remaining) {
      if (pending[index].before === 0) {
        next = index;
        break;
      }
    }
    remaining.delete(next);
    ordered.push(pending[next].object);
    for (const index of pending[next].after) {
      pending[index].before--;
    }
  }
  return ordered;
}
