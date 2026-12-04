import { describe, expect, it } from 'vitest';
import { initial, sandboxGame } from '../game/engine';
import { chooseVisit, projectCounterPlacement, projectFurniturePlacement, visitorPlan } from './visitor-routes';
import { roomFurniture } from './room-grid';

describe('visitor routes', () => {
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
