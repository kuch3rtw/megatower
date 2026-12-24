import { expect, it } from 'vitest';
import { Game, pace, pt, same } from '../../../src/entities/shift';
import { guardPlan, type GuardId } from '../../../src/pages/shift/runtime/guard';
import { nearbyFloor, stopWindow } from '../../../src/pages/shift/runtime/intercept';

function scene(id: GuardId) {
  const g = new Game();
  if (id === 'watch') {
    g.startBayPractice();
    g.door10.hasTen = false;
    g.player.pos = pt(0, 6);
  } else g.start();
  const npc = id === 'patrol' ? g.patrolGuard : g.watch!;
  const plan = guardPlan(g, id, npc.pos, false);
  return { g, npc, plan, meeting: plan.meeting! };
}

for (const id of ['patrol', 'watch'] as const) {
  it('previews a single stop without moving and waits for the real ' + id + ' pass', () => {
    const { g, npc, plan, meeting } = scene(id);
    expect(g.time).toBe(0);
    expect(g.player.quiet || g.theft.pending).toBe(false);
    expect(g.player.route).toEqual([]);
    expect(meeting.id).toBe(id);
    expect(plan.danger).toEqual([]);
    expect(plan.steps?.at(-1)).toEqual(meeting.cell);
    expect(meeting.path.at(-1)?.p).toEqual(meeting.stop.p);
    g.theft.intercept(meeting);
    expect(g.player.quiet && g.theft.pending).toBe(true);
    let waited = false;
    for (let i = 0; i < 1000 && g.theft.pending; i++) {
      if (!g.player.route.length && same(g.player.pos, meeting.cell)) waited = true;
      expect(g.vault.hasCard || g.door10.hasTen).toBe(false);
      g.tick(1 / 60);
    }
    expect(g.outcome).toBe('');
    expect(g.theft.pending).toBe(false);
    expect(npc.pos).toEqual(meeting.stop.p);
    expect(g.player.pos).toEqual(meeting.cell);
    expect(g.vault.hasCard).toBe(id === 'patrol');
    expect(g.door10.hasTen).toBe(id === 'watch');
    if (id === 'watch') expect(waited).toBe(true);
    else expect(g.reader.cardCheck).toBe(0);
  });

  it.each(['noise', 'chase', 'turnOffQuiet', 'stop', 'redirect', 'detour', 'timeout'] as const)(
    id + ' abandons the committed stop on %s', reason => {
      const { g, npc, meeting } = scene(id);
      g.theft.intercept(meeting);
      if (reason === 'noise') expect(g.events.noise(npc.pos, 4, npc.inside)).toBe(true);
      if (reason === 'chase') npc.pursuit = { last: g.player.pos, lost: 0, reaction: .2, grip: 0, checking: 0 };
      if (reason === 'turnOffQuiet') g.player.toggleQuiet();
      if (reason === 'stop') g.player.stop();
      if (reason === 'detour') npc.pos = pt(7, 7);
      if (reason === 'timeout') g.time = meeting.end;
      const redirect = id === 'watch' ? pt(1, 6) : pt(6, 6);
      if (reason === 'redirect') g.player.go(redirect);
      g.theft.check();
      expect(g.theft.pending || g.theft.awaitingDeparture).toBe(false);
      expect(g.vault.hasCard || g.door10.hasTen).toBe(false);
      if (reason === 'redirect') expect(g.player.route.at(-1)).toEqual(redirect);
    });
}

it('uses receiving floor geometry even where the warehouse has a wall', () => {
  const { g, npc } = scene('watch');
  npc.pos = pt(1, 2);
  expect(nearbyFloor(g, npc).some(p => same(p, pt(0, 2)))).toBe(true);
});

it('counts down the opening conversation and switches to an interception while moving', () => {
  const { g, npc } = scene('patrol');
  g.advanceFrame(2 * pace);
  expect(stopWindow(g, npc).left).toBeCloseTo(2 * pace);
  g.advanceFrame(2.4 * pace);
  const plan = guardPlan(g, 'patrol', npc.pos, false);
  expect(plan.window.left).toBe(0);
  expect(plan.approach).toBe(false);
  expect(plan.meeting?.stop.activity).toBe('reader');
});

it('does not auto-follow a guard into another room or use an owned pass', () => {
  const { g, npc } = scene('watch');
  g.door10.collectPass();
  expect(guardPlan(g, 'watch', npc.pos, false).forecast).toBeUndefined();
  g.door10.hasTen = false;
  npc.crossing = .5;
  expect(guardPlan(g, 'watch', npc.pos, false).meeting).toBeUndefined();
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
    expect(nearbyFloor(g, npc).filter(p => npc.canReachPass(g, p)).length).toBeGreaterThanOrEqual(2);
  }
  expect(posts).toEqual(['crossAisle', 'inspect', 'returnAisle']);
});
