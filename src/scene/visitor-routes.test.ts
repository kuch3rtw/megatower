import { describe, expect, it } from 'vitest';
import { initial, sandboxGame } from '../game/engine';
import { chooseVisit, visitorPlan } from './visitor-routes';

describe('visitor routes', () => {
  it('finds an exterior entrance and reaches the starter counter', () => {
    const game = initial();
    const plan = visitorPlan(game)!;
    expect(plan.visits.length).toBeGreaterThan(1);
    for (const visit of plan.visits) {
      expect(visit.shop).toBe(game.shops[0]);
      expect(visit.path[0]).toEqual(plan.entry.outside);
      expect(visit.path.at(-1)?.x).toBe(2.05);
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
