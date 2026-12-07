import type { InteractionSlot } from '../../../../entities/tower';

type Pixel = readonly [x: number, y: number];

type LayerCuts = {
  surface: readonly Pixel[];
  front: readonly Pixel[];
  tabletop?: readonly Pixel[];
};

export const interiorLayerCuts: Record<string, LayerCuts | undefined> = {
  booth: {
    surface: [],
    tabletop: [[168, 348], [405, 224], [498, 252], [505, 283], [275, 418], [267, 497],
      [231, 508], [197, 490], [196, 462], [228, 444], [229, 401], [169, 371]],
    front: [[80, 539], [296, 425], [331, 392], [533, 274], [575, 281]]
  },
  counter: {
    surface: [[78, 1000], [205, 920], [320, 891], [452, 812], [569, 867]],
    front: [[78, 1227], [238, 1227], [280, 1092], [389, 1034], [495, 977], [569, 977]]
  }
};

function cutAt(points: readonly Pixel[], x: number) {
  const end = points.findIndex(([right]) => right > x);
  if (end < 0) return points[points.length - 1][1];
  if (!end) return points[0][1];
  const [left, top] = points[end - 1];
  const [right, bottom] = points[end];
  return top + (bottom - top) * (x - left) / (right - left);
}

export function interiorLayerAt(cuts: LayerCuts, x: number, y: number) {
  if (y >= cutAt(cuts.front, x)) return 2;
  if (!cuts.tabletop) return y >= cutAt(cuts.surface, x) ? 1 : 0;
  let inside = false;
  for (const [index, [ax, ay]] of cuts.tabletop.entries()) {
    const [bx, by] = cuts.tabletop[(index + 1) % cuts.tabletop.length];
    if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) inside = !inside;
  }
  return inside ? 1 : 0;
}

export function occupiedLayer(slot: InteractionSlot, behindTable = false) {
  if (slot.role === 'worker') return 0.75;
  if (behindTable) return 0.25;
  return slot.facing.x + slot.facing.y > 0 ? 0.25 : 0.75;
}
