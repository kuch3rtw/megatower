import { expect, test } from 'vitest';
import {
  buildFloor,
  canExpand,
  expand,
  expansionLots,
  gameOnFloor,
  gridFor,
  initial,
  landFor,
  migrateFloorGrids,
  resizeFloorGrid,
  saveFloorLayout,
  campaignVisitorPlan
} from '../../../../../src/entities/tower';
import { floorViewBounds, iso } from '../../../../../src/pages/tower/ui/scene/scene-art';

test.each([[5, 5], [7, 7], [9, 9], [9, 6], [101, 5]])('%i × %i supports adjacent expansion at its actual boundary', (width, height) => {
  const started = resizeFloorGrid({ ...initial(), cash: 10000 }, { width, height })!;
  expect(landFor(started)).toHaveLength(4);
  const expanded = Array.from({ length: width - 3 }, (_, i) => ({ x: i + 4, y: 2 }))
    .reduce(expand, started);
  expect(landFor(expanded)).toContainEqual({ x: width, y: 2 });
  expect(canExpand(expanded, { x: width + 1, y: 2 })).toBe(false);
  expect(canExpand(expanded, { x: width, y: 4 })).toBe(false);
  expect(expansionLots(expanded)).toContainEqual({ x: width, y: 3 });

  const moved = { ...expanded, shops: [{ ...started.shops[0], x: width, y: 2 }] };
  expect(campaignVisitorPlan(moved)?.visits).toHaveLength(3);
  const home = iso(width, 2);
  const bounds = floorViewBounds(landFor(moved));
  expect(home.x).toBeLessThanOrEqual(bounds.maxX);
  expect(home.y).toBeLessThanOrEqual(bounds.maxY);
});

test('each floor can resize independently and legacy migration preserves occupied cells', () => {
  const started = resizeFloorGrid(initial(), { width: 9, height: 7 })!;
  const tower = buildFloor({ ...started, generator: { x: 3, y: 3, level: 2 } });
  const upper = gameOnFloor(tower, 1);
  expect(gridFor(upper)).toEqual({ width: 9, height: 7 });
  const saved = saveFloorLayout(tower, 1, resizeFloorGrid(upper, { width: 7, height: 9 })!);
  expect(gridFor(saved)).toEqual({ width: 9, height: 7 });
  expect(gridFor(gameOnFloor(saved, 1))).toEqual({ width: 7, height: 9 });
  expect(resizeFloorGrid(upper, { width: 2, height: 5 })).toBeNull();

  const old = { ...initial(), shops: [{ x: 8, y: 2, kind: 0, level: 1 }] };
  const migrated = migrateFloorGrids(old);
  expect(gridFor(migrated)).toEqual({ width: 8, height: 5 });
  expect(landFor(migrated)).toContainEqual({ x: 8, y: 2 });
  expect(gridFor(migrateFloorGrids(initial()))).toEqual({ width: 5, height: 5 });
});
