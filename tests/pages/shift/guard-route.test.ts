import { expect, it } from 'vitest';
import { Game, pace, pt, same } from '../../../src/entities/shift';
import { guardPlan, type GuardId } from '../../../src/pages/shift/runtime/guard';
import { stopWindow } from '../../../src/pages/shift/runtime/guard-position';

function scene(id: GuardId) {
  const g = new Game();
  if (id === 'watch') {
    g.startBayPractice();
    g.door10.hasTen = false;
    g.player.pos = pt(0, 6);
  } else g.start();
  const npc = id === 'patrol' ? g.patrolGuard : g.watch!;
  return { g, npc };
}

for (const id of ['patrol', 'watch'] as const) {
  it('starts a direct theft now even if the remaining stop is too short for ' + id, () => {
    const { g, npc } = scene(id);
    g.watch!.talking = false;
    npc.wait = .01;
    const plan = guardPlan(g, id, npc.pos, false);
    expect(g.player.route).toEqual([]);
    expect(g.theft.pending).toBe(false);
    expect(plan.steal).toBeDefined();
    expect(plan.steps?.at(-1)).toEqual(plan.steal);
    g.theft.approachPass(id, plan.steal!);
    expect(g.player.route).toEqual(plan.steps);
    expect(g.theft.pending).toBe(true);
    const start = npc.pos;
    for (let i = 0; i < 90; i++) g.tick(1 / 60);
    expect(g.player.route.at(-1)).not.toEqual(plan.steal);
    expect(npc.pos).not.toEqual(start);
    expect(g.theft.approaching).toBe(id);
    g.player.interrupt();
    expect(g.theft.pending).toBe(false);
    expect(g.player.route).toEqual([]);
  });
}

it('takes the shortest route even when a longer approach avoids the exposed cell', () => {
  const { g, npc } = scene('patrol');
  g.watch!.talking = false;
  g.props.cart = pt(3, 5);
  g.player.pos = pt(3, 6);
  const exposed = pt(4, 4);
  npc.drawsSector = () => true;
  npc.sees = (_, cell) => same(cell, exposed);
  const plan = guardPlan(g, 'patrol', npc.pos, false);
  const detour = g.player.planWalk(pt(3, 4), false, npc.pos)!;
  expect(plan.rear).toContainEqual(pt(3, 4));
  expect(detour).not.toContainEqual(exposed);
  expect(plan.steps!.length).toBeLessThan(detour.length);
  expect(plan.steal).toEqual(exposed);
  expect(plan.danger).toContainEqual(exposed);
  expect(plan.reason).toBe('Путь на виду');
});

it('routes around the occupied cell even when the ordinary floor path crosses it', () => {
  const { g, npc } = scene('patrol');
  npc.pos = pt(4, 4);
  npc.heading = 0;
  g.player.pos = pt(4, 6);
  const plan = guardPlan(g, 'patrol', npc.pos, false);
  expect(plan.steps?.length).toBeGreaterThan(0);
  expect(plan.steps).not.toContainEqual(npc.pos);
  g.theft.approachPass('patrol', plan.steal!);
  expect(g.player.route).toEqual(plan.steps);
});

it('uses receiving floor geometry even where the warehouse has a wall', () => {
  const { g, npc } = scene('watch');
  npc.pos = pt(1, 2);
  expect(g.theft.nearbyFloor('watch').some(p => same(p, pt(0, 2)))).toBe(true);
});

it('counts down the opening conversation without planning a future stop', () => {
  const { g, npc } = scene('patrol');
  g.advanceFrame(2 * pace);
  expect(stopWindow(g, npc).left).toBeCloseTo(2 * pace);
  g.advanceFrame(2.4 * pace);
  const plan = guardPlan(g, 'patrol', npc.pos, false);
  expect(plan.window.left).toBe(0);
  expect(g.theft.pending).toBe(false);
  expect(g.player.route).toEqual([]);
});

it('does not auto-follow a guard into another room or use an owned pass', () => {
  const { g, npc } = scene('watch');
  g.door10.collectPass();
  expect(guardPlan(g, 'watch', npc.pos, false).steal).toBeUndefined();
  g.door10.hasTen = false;
  npc.crossing = .5;
  expect(guardPlan(g, 'watch', npc.pos, false).steal).toBeUndefined();
});

it('leaves time for a quiet approach after the reader releases 09', () => {
  const { g, npc } = scene('patrol');
  for (let i = 0; i < 720 && g.vault.doorVisit !== 'inspected'; i++) g.tick(1 / 60);
  expect(g.vault.doorVisit).toBe('inspected');
  expect(npc.wait / pace).toBeGreaterThanOrEqual(2);
  expect(npc.canReachPass(g, pt(2, 4))).toBe(true);
});

it('offers multiple reachable tiles for at least two seconds at each receiving post', () => {
  const { g, npc } = scene('watch');
  g.player.hidden = true;
  const posts: string[] = [];
  for (let i = 0; i < 1800 && npc.inside; i++) {
    g.tick(1 / 60);
    if (npc.wait !== npc.stop.wait || !npc.stop.activity || !npc.wait) continue;
    posts.push(npc.stop.name ?? npc.stop.activity);
    expect(npc.wait / pace).toBeGreaterThanOrEqual(2);
    expect(g.theft.nearbyFloor('watch').filter(p => npc.canReachPass(g, p)).length).toBeGreaterThanOrEqual(2);
  }
  expect(posts).toEqual(['crossAisle', 'inspect', 'returnAisle']);
});
