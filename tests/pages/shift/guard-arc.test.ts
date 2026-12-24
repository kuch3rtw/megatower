import { expect, it } from 'vitest';
import { Game, pt } from '../../../src/entities/shift';
import { guardFor, guardPlan, type GuardId } from '../../../src/pages/shift/runtime/guard';

function setup(id: GuardId) {
  const g = new Game();
  g.start();
  const npc = guardFor(g, id)!;
  npc.pos = pt(4, 4);
  npc.heading = Math.PI;
  npc.wait = 10;
  g.player.pos = pt(4, 7);
  const plan = guardPlan(g, id, pt(4, 4), false);
  return { g, npc, plan };
}

for (const id of ['patrol', 'watch'] as const) {
  it('previews a fixed rear cell and takes only the selected pass from ' + id, () => {
    const { g, plan } = setup(id);
    expect(plan.approach).toBe(true);
    expect(plan.rear).toContainEqual(plan.steal);
    expect(plan.steps?.at(-1)).toEqual(plan.steal);
    expect(g.player.route).toEqual([]);
    expect(g.player.quiet).toBe(false);
    g.theft.approachPass(id, plan.steal!);
    expect(g.player.quiet).toBe(true);
    expect(g.player.route).toEqual(plan.steps);
    expect(g.theft.pending).toBe(true);
    for (let i = 0; i < 170 && g.theft.pending; i++) g.tick(1 / 60);
    expect(g.player.pos).toEqual(plan.steal);
    expect(g.theft.pending).toBe(false);
    expect(g.vault.hasCard).toBe(id === 'patrol');
    expect(g.door10.hasTen).toBe(id === 'watch');
    expect(guardPlan(g, id, pt(3, 5), false).inspect).toBe(true);
  });

  it('walks without stealing or changing quiet mode for ' + id, () => {
    const { g, plan } = setup(id);
    g.player.go(plan.walk!);
    for (let i = 0; i < 90; i++) g.tick(1 / 60);
    expect(g.player.pos).toEqual(plan.walk);
    expect(g.player.quiet || g.vault.hasCard || g.door10.hasTen).toBe(false);
  });

  it('can take a pass immediately after choosing steal next to ' + id, () => {
    const { g, plan } = setup(id);
    g.player.pos = plan.steal!;
    const near = guardPlan(g, id, pt(4, 4), false);
    expect(near.near).toBe(true);
    expect(near.walk).toBeDefined();
    g.theft.approachPass(id, near.steal!);
    expect(g.player.quiet).toBe(true);
    expect(g.vault.hasCard || g.door10.hasTen).toBe(true);
    expect(g.theft.pending).toBe(false);
  });

  it.each(['turn', 'leave', 'chase', 'stop', 'quiet', 'redirect'])(id + ' cancels on %s', reason => {
    const { g, npc, plan } = setup(id);
    g.theft.approachPass(id, plan.steal!);
    expect(g.theft.pending).toBe(true);
    if (reason === 'turn') npc.heading = 0;
    if (reason === 'leave') npc.pos = pt(5, 4);
    if (reason === 'chase') npc.pursuit = { last: g.player.pos, lost: 0, reaction: .2, grip: 0, checking: 0 };
    if (reason === 'stop') g.player.stop();
    if (reason === 'quiet') g.player.toggleQuiet();
    if (reason === 'redirect') g.player.go(pt(6, 7));
    g.theft.check();
    expect(g.theft.pending).toBe(false);
    expect(g.player.route.at(-1)).toEqual(reason === 'redirect' ? pt(6, 7) : undefined);
    expect(g.vault.hasCard || g.door10.hasTen).toBe(false);
    if (reason === 'chase') expect(guardPlan(g, id, pt(4, 4), false).disabled).toBe(true);
  });
}

it('distinguishes an interrupted patrol from pursuit and restores the forecast after resuming', () => {
  const g = new Game();
  g.start();
  const npc = g.patrolGuard;
  const plan = () => guardPlan(g, 'patrol', npc.pos, false);
  expect(plan().meeting).toBeDefined();
  g.watch!.talking = false;
  g.patrol.assign('investigate', pt(5, 4));
  const interrupted = plan();
  expect(interrupted.disabled).toBe(true);
  expect(interrupted.reason).toContain('отвлёкся');
  expect(interrupted.walkSteps?.length).toBeGreaterThan(0);
  npc.pursuit = { last: g.player.pos, lost: 0, reaction: .2, grip: 0, checking: 0 };
  expect(plan().chasing).toBe(true);
  expect(plan().reason).toContain('погоне');
  npc.pursuit = undefined;
  g.patrol.assign('patrol', npc.stop.p);
  expect(plan().meeting).toBeDefined();
  expect(g.theft.pending || g.player.quiet).toBe(false);
});
