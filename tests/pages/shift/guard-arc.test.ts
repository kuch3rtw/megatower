import { selectContext } from '../../../src/pages/shift/ui/context/select';
import { createShiftRen } from '../../../src/pages/shift/runtime/ren';
import { arcActions } from '../../../src/pages/shift/runtime/action-arc';
import { expect, it } from 'vitest';
import { Game, pt } from '../../../src/entities/shift';
import { guardFor, guardPlan, type GuardId } from '../../../src/pages/shift/runtime/guard';

function setup(id: GuardId) {
  const g = new Game();
  g.start();
  g.player.quiet = false;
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

  it('finishes the same theft after ' + id + ' walks away and stops again', () => {
    const { g, npc, plan } = setup(id);
    g.theft.approachPass(id, plan.steal!);
    for (let i = 0; i < 10; i++) g.tick(1 / 60);
    npc.pos = pt(6, 4);
    for (let i = 0; i < 240 && g.theft.pending; i++) g.tick(1 / 60);
    expect(g.theft.pending).toBe(false);
    expect(g.vault.hasCard).toBe(id === 'patrol');
    expect(g.door10.hasTen).toBe(id === 'watch');
    expect(g.player.pos).not.toEqual(plan.steal);
  });

  it.each(['turn', 'leave'])(id + ' keeps the order on %s and replans to the current rear', reason => {
    const { g, npc, plan } = setup(id);
    g.theft.approachPass(id, plan.steal!);
    if (reason === 'turn') npc.heading = 0;
    else npc.pos = pt(6, 4);
    g.theft.check();
    const next = guardPlan(g, id, npc.pos, false);
    expect(g.theft.approaching).toBe(id);
    expect(next.steal).toBeDefined();
    expect(next.steal).not.toEqual(plan.steal);
    expect(g.player.route).toEqual(next.steps);
    expect(g.vault.hasCard || g.door10.hasTen).toBe(false);
    g.player.interrupt();
    g.theft.check();
    expect(g.theft.pending || g.player.canResume).toBe(false);
    expect(g.player.route).toEqual([]);
  });

  it.each(['chase', 'stop', 'quiet', 'redirect'])(id + ' cancels on %s', reason => {
    const { g, npc, plan } = setup(id);
    g.theft.approachPass(id, plan.steal!);
    expect(g.theft.pending).toBe(true);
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

it('allows a direct attempt while distracted but never during pursuit', () => {
  const { g, npc } = setup('patrol');
  g.watch!.talking = false;
  g.patrol.assign('investigate', pt(5, 4));
  const plan = () => guardPlan(g, 'patrol', npc.pos, false);
  expect(plan().steal).toBeDefined();
  npc.pursuit = { last: g.player.pos, lost: 0, reaction: .2, grip: 0, checking: 0 };
  expect(plan().disabled).toBe(true);
  expect(plan().reason).toContain('погоне');
  expect(g.theft.pending || g.player.quiet).toBe(false);
});

it.each(['guard', 'context'])('orders theft during the reader check via %s without tapping the hand', source => {
  const g = new Game([], false, { staffed: false });
  g.started = g.player.quiet = true;
  const tick = (frames: number) => {
    for (let i = 0; i < frames; i++) g.tick(1 / 60);
  };
  for (const [y, delay] of [[6, 48], [5, 84]]) {
    expect(g.player.go(pt(2, y))).toBe(true);
    for (let i = 0; g.player.route.length && i < 600; i++) tick(1);
    tick(delay);
  }
  expect(g.reader.cardCheck).toBeGreaterThan(0);
  const ren = createShiftRen({ game: g, paused: false, aim: '' });
  const context = () => selectContext({ g, aim: '', paused: false, guide: false, hintMode: 'full' });
  if (source === 'guard') {
    const cell = g.patrolGuard.pos;
    const plan = guardPlan(g, 'patrol', cell, false);
    expect(plan.steal).toEqual(pt(2, 4));
    expect(plan.reason).toContain('ожидание');
    const choice = { room: 'guard', id: 'patrol', inside: false, position: cell, cell, offset: pt(0, 0), plan } as const;
    expect(arcActions(g, choice, false).use).toBe(true);
    expect(g.player.route).toEqual([]);
    ren.interact({ kind: 'guard', choice });
  } else {
    const command = context().buttons.find(b => b.label === 'Украсть')?.command;
    expect(command).toEqual({ kind: 'steal', id: 'patrol' });
    if (typeof command === 'object') ren.interact(command);
  }
  tick(39);
  expect(g.player.pos).toEqual(pt(2, 4));
  expect(g.theft.pending).toBe(true);
  expect(context().buttons.some(b => b.label === 'Украсть')).toBe(false);
  expect(g.vault.hasCard).toBe(false);
  tick(42);
  expect(g.vault.hasCard).toBe(true);
  expect(g.theft.pending).toBe(false);
});
