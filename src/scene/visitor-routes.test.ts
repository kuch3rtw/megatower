import { previewCorridors, previewShops } from './venues';
import { campaignVisitorPlan } from './visitor-routes';
import { describe, expect, it } from 'vitest';
import { demoBooth, initial, sandboxGame } from '../game/engine';
import { chooseVisit, preservesPublicAccess, sameVisitRoute, projectCounterPlacement, projectFurniturePlacement, visitorPlan } from './visitor-routes';
import { roomFurniture } from './room-grid';

describe('visitor routes', () => {
  it('only crosses a partition between businesses when a doorway exists', () => {
    const game = initial();
    const ramen = game.shops[0];
    const arcade = { x: 3, y: 2, kind: 1, level: 1 };
    const shops = [ramen, arcade];
    expect(new Set(visitorPlan({ shops })?.visits.map(visit => visit.shop.kind)).size).toBe(1);
    expect(new Set(visitorPlan({ shops, roomDoors: [[ramen, arcade]] })?.visits.map(visit => visit.shop.kind))).toEqual(new Set([0, 1]));
  });
  it('requires a public route to a new business', () => {
    const game = initial();
    const ramen = game.shops[0];
    const arcade = { x: 3, y: 2, kind: 1, level: 1 };
    const next = { ...game, shops: [ramen, arcade] };
    expect(preservesPublicAccess(game, next)).toBe(false);
    expect(preservesPublicAccess(game, { ...next, roomDoors: [[ramen, arcade]] })).toBe(false);

    const connected = { ...next, corridors: [{ x: 2, y: 3 }, { x: 3, y: 3 }] };
    expect(preservesPublicAccess(game, connected)).toBe(true);
    expect(preservesPublicAccess(connected, next)).toBe(false);
  });

  it('keeps an active itinerary only when its destination and every segment still match', () => {
    const visit = visitorPlan(initial())!.visits[0];
    expect(sameVisitRoute(visit, { ...visit, path: visit.path.map(point => ({ ...point })) })).toBe(true);
    expect(sameVisitRoute(visit, { ...visit, path: visit.path.slice(1) })).toBe(false);
    expect(sameVisitRoute(visit, { ...visit, shop: { ...visit.shop, kind: 1 } })).toBe(false);
  });

  it('moves a single furnishing and rejects an occupied destination', () => {
    const game = sandboxGame();
    const plan = visitorPlan(game)!;
    const boothRoom = game.shops[1];
    const placement = { column: 2, row: 0, rotated: false };
    const moved = projectFurniturePlacement(game, plan, boothRoom, 'planter:4:4', placement)!;
    expect(moved.shops[1].furniture?.['planter:4:4']).toEqual(placement);
    expect(moved.shops[0]).toBe(game.shops[0]);
    expect(projectFurniturePlacement(game, plan, boothRoom, 'planter:4:4', { ...placement, column: 0, row: 1 })).toBeNull();
  });
  it('transfers furniture between rooms of the same kind without leaving a copy', () => {
    const game = sandboxGame();
    const plan = visitorPlan(game)!;
    const [kitchen, boothRoom, , arcade] = game.shops;
    const placement = { column: 2, row: 0, rotated: false };
    const moved = projectFurniturePlacement(game, plan, boothRoom, 'planter:4:4', placement, kitchen)!;
    expect(roomFurniture(moved.shops[1], 1).some(item => item.name === 'planter')).toBe(false);
    expect(roomFurniture(moved.shops[0], 0)).toEqual([expect.objectContaining({ name: 'planter', placement })]);
    expect(projectFurniturePlacement(game, plan, boothRoom, 'planter:4:4', placement, arcade)).toBeNull();
  });
  it('keeps the existing entrance and all three counter spots accessible when testing a move', () => {
    const game = initial();
    const plan = visitorPlan(game)!;
    const placement = { column: 0, row: 0, rotated: true };
    const moved = projectCounterPlacement(game, plan, game.shops[0], placement)!;
    expect(moved.shops[0].counterPlacement).toEqual(placement);
    expect(visitorPlan(moved, plan.entry)?.visits).toHaveLength(3);
    expect(projectCounterPlacement(game, plan, game.shops[0], { column: 3, row: 1, rotated: false })).toBeNull();
    expect(projectCounterPlacement(game, plan, game.shops[0], { column: 1, row: 3, rotated: true })).toBeNull();
  });
  it('finds an exterior entrance and reaches the starter counter', () => {
    const game = initial();
    const plan = visitorPlan(game)!;
    expect(plan.visits).toHaveLength(3);
    for (const visit of plan.visits) {
      expect(visit.shop).toBe(game.shops[0]);
      expect(visit.path[0]).toEqual(plan.entry.outside);
      expect(visit.path.at(-1)?.x).toBeCloseTo(1.95);
    }
  });

  it('routes through the sandbox to all three activities without diagonal shortcuts', () => {
    const plan = visitorPlan(sandboxGame())!;
    expect(plan.entry.at).toEqual({ x: 3.05, y: 3.5 });
    expect(new Set(plan.visits.map(visit => visit.shop.kind))).toEqual(new Set([0, 1, 2]));
    for (const visit of plan.visits) {
      for (let i = 1; i < visit.path.length; i++) {
        const [from, to] = visit.path.slice(i - 1, i + 1);
        expect(from.x === to.x || from.y === to.y).toBe(true);
      }
    }
  });

  it('alternates between venues and skips reserved positions', () => {
    const { visits } = visitorPlan(sandboxGame())!;
    const occupied = new Set<string>();
    const kinds = new Set<number>();
    for (let i = 0; i < 3; i++) {
      const visit = chooseVisit(visits, occupied, i)!;
      expect(occupied.has(visit.id)).toBe(false);
      occupied.add(visit.id);
      kinds.add(visit.shop.kind);
    }
    expect(kinds.size).toBe(3);
    expect(chooseVisit(visits, new Set(visits.map(visit => visit.id)), 3)).toBeUndefined();
  });
});

it('connects both art preview venues to one public entrance', () => {
  const plan = campaignVisitorPlan({ shops: previewShops, corridors: previewCorridors })!;
  expect(new Set(plan.visits.map(({ shop }) => shop.kind))).toEqual(new Set([0, 1]));
  expect(previewCorridors.some(room => Math.abs(room.x - plan.entry.at.x) <= 0.5
    && Math.abs(room.y - plan.entry.at.y) <= 0.5)).toBe(true);
});

it('makes two distinct approaches to the demonstration booth through the public entrance', () => {
  const state = sandboxGame();
  const plan = campaignVisitorPlan(state)!;
  const demo = (visits: typeof plan.visits) => visits.filter(({ slot }) => slot.id.includes(`:${demoBooth}:`));
  expect(demo(plan.visits)).toHaveLength(2);
  expect(new Set(demo(plan.visits).map(visit => visit.id)).size).toBe(2);

  const room = state.shops[1];
  const rotated = projectFurniturePlacement(state, plan, room, demoBooth, { column: 0, row: 1, rotated: true });
  expect(rotated).not.toBeNull();
  expect(demo(campaignVisitorPlan(rotated!, plan.entry)!.visits)).toHaveLength(2);
});
