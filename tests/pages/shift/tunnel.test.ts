import { expect, it } from 'vitest';
import { Game, fixed, pt } from '../../../src/entities/shift';
import { arcActions } from '../../../src/pages/shift/runtime/action-arc';

const lift = pt(8, 4), breaker = pt(8, 2);
const choice = {room:'hall',id:'tunnel',position:fixed.tunnel,cell:lift,offset:pt(0,0)} as const;
function atEntrance(y = 4) {
  const g = new Game();
  g.start();
  g.watch!.inside = true;
  g.patrolGuard.pos = pt(1,2);
  g.patrolGuard.wait = 20;
  g.player.pos = pt(8,y);
  return g;
}

function sheltered() {
  const g = atEntrance();
  g.actions.hideInTunnel();
  g.advanceFrame(1.3);
  expect(g.passages.waitingInside).toBe(true);
  return g;
}

it.each([2,4])('distinguishes entry, shelter and traversal from y=%i', y => {
  const g = atEntrance(y);
  expect(arcActions(g,choice,false)).toMatchObject({walk:false,hide:true,use:true});
  expect(arcActions(g,{...choice,preview:'hide'},false).effect?.move?.to).toEqual(fixed.tunnel);
  expect(arcActions(g,{...choice,preview:'use'},false).effect?.move?.to).toEqual(pt(8, 6-y));
  g.actions.hideInTunnel();
  g.advanceFrame(3);
  expect(g.passages.waitingInside).toBe(true);
  expect(g.passages.exposedAtTunnel).toBe(false);
  expect(g.player.go(pt(8,y))).toBe(true);
  g.advanceFrame(1.5);
  expect(g.player.pos).toEqual(pt(8,y));
  g.actions.interact('tunnel');
  g.advanceFrame(2);
  expect(g.passages.transit).toBeUndefined();
  expect(g.player.pos).toEqual(pt(8, 6-y));
});

it('cancels the planned hide together with its approach', () => {
  const g = atEntrance(6);
  g.actions.hideInTunnel();
  expect(g.player.queued?.hideInside).toBe(true);
  g.player.walk(pt(8, 5));
  g.advanceFrame(1);
  expect(g.player.queued).toBeUndefined();
  g.actions.interact('tunnel');
  g.advanceFrame(3);
  expect(g.player.pos).toEqual(breaker);
});

it('preserves the case, slower crawl and scrape on a planned hide', () => {
  const g = atEntrance();
  g.cargo.parcel = {kind:'ren'};
  g.actions.hideInTunnel();
  g.advanceFrame(1);
  expect(g.passages.waitingInside).toBe(false);
  expect(g.events.audio).toContain('scrape');
  g.advanceFrame(2);
  expect(g.passages.waitingInside).toBe(true);
  expect(g.cargo.carried).toBe(true);
});

it('ignores exposure in the path cost but skips a blocked exit and stays put if both are blocked', () => {
  const g = sheltered();
  const goal = pt(8, 5);
  g.patrolGuard.pos = pt(7, 4);
  g.patrolGuard.heading = Math.PI/2;
  expect(g.vision.sees(lift)).toBe(true);
  expect(g.player.planWalk(goal)?.[0]).toEqual(lift);
  g.patrolGuard.pos = lift;
  const alternate = g.player.planWalk(goal);
  expect(alternate?.[0]).toEqual(breaker);
  expect(alternate?.at(-1)).toEqual(goal);
  g.watch!.inside = false;
  g.watch!.pos = breaker;
  expect(g.player.planWalk(goal)).toBeUndefined();
  expect(g.player.go(goal)).toBe(false);
  expect(g.passages.waitingInside).toBe(true);
  expect(g.events.msg).toContain('Оба выхода');
  g.watch!.inside = true;
  expect(g.player.go(goal)).toBe(true);
  expect(g.player.route).toEqual(alternate);
});

it('includes the remaining crawl in ties and never exits for an unreachable floor', () => {
  const g = atEntrance();
  g.actions.interact('tunnel');
  g.advanceFrame(1.05);
  g.passages.holdTunnel();
  g.advanceFrame(.1);
  expect(g.passages.waitingInside).toBe(true);
  const goal = pt(6,3);
  expect(g.routes.walkRoute(lift,goal)?.length).toBe(g.routes.walkRoute(breaker,goal)?.length);
  expect(g.player.planWalk(goal)?.[0]).toEqual(breaker);
  expect(g.player.go(pt(2,1))).toBe(false);
  expect(g.passages.waitingInside).toBe(true);
});
