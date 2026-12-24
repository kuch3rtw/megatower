import {
  Game, cardMount, machines, pt, spareCard, Guard, fixtures, hitPanel, nearby,
} from '../../../src/entities/shift';
import { expect, it } from 'vitest';
import { PropMotion } from '../../../src/pages/shift/props';
import { depthQueue } from '../../../src/pages/shift/occlusion';
import { missionMap } from './render-map';

function samePost(inside: boolean) {
  const g = new Game();
  g.started = true;
  g.door10.inside = inside;
  g.watch!.talking = false;
  for (const npc of g.guards) {
    npc.pos = pt(5, 2);
    npc.heading = 0;
    npc.inside = inside;
    npc.wait = 0;
  }
  return g;
}

it.each([true, false])('reacts to a close pass from either side in both assignments, bay=%s', inside => {
  const g = samePost(inside);
  for (const npc of [...g.guards, new Guard(pt(5, 2), 0)]) {
    npc.inside = inside;
    g.player.pos = pt(5, 2.7);
    expect(npc.observe(g, .01)).toMatchObject({ identified: true, visible: true, contact: false });
    g.player.pos = pt(5, 1);
    expect(npc.observe(g, .1)).toMatchObject({ identified: false, visible: false });
    expect(npc.canReachPass(g, g.player.pos)).toBe(true);
    g.player.pos = pt(5, 1.5);
    expect(npc.observe(g, .01)).toMatchObject({ identified: true, contact: true });
    npc.inside = !inside;
    expect(npc.observe(g, .01)).toMatchObject({ identified: false, contact: false });
  }
});

it.each([true, false])('uses the same recognition clock, field of view and cover, quiet=%s', quiet => {
  const g = samePost(true);
  g.player.quiet = quiet;
  g.player.pos = pt(5, 3);
  for (const npc of g.guards) {
    expect(npc.spreadFor(g)).toBe(.78);
    expect(npc.rangeFor(g)).toBe(5.25);
    expect(npc.observe(g, (quiet ? .61 : .36) / 4).visible).toBe(true);
    expect(npc.suspicion).toBeCloseTo(.5);
    npc.pos = pt(5, 4);
    npc.heading = -Math.PI / 2;
    expect(npc.sees(g, pt(2, 4))).toBe(false);
    g.props.power = false;
    expect(npc.rangeFor(g)).toBe(3.2);
    expect(npc.spreadFor(g)).toBe(.39);
    g.props.power = true;
  }
});

it('uses the same breaker for the warehouse and receiving guard without cutting the laser circuit', () => {
  const g = samePost(false);
  g.watch!.inside = true;
  g.player.pos = pt(7, 1);
  expect(g.actions.use('light')).toBe(true);
  for (const npc of g.guards) {
    expect(npc.rangeFor(g)).toBe(3.2);
    expect(npc.spreadFor(g)).toBe(.39);
  }
  expect(g.security.sensorsArmed).toBe(true);
  expect(g.actions.use('light')).toBe(true);
  for (const npc of g.guards) {
    expect(npc.rangeFor(g)).toBe(5.25);
    expect(npc.spreadFor(g)).toBe(.78);
  }
});

it.each([0, 1])('starts pursuit on the first frame of a point-blank encounter for guard %i', index => {
  const g = samePost(true);
  g.guards[1-index].inside = false;
  g.player.pos = pt(5, 2.65);
  g.tick(1/60);
  expect(g.guards[index].pursuit).toBeDefined();
  expect(g.guards[1-index].pursuit).toBeUndefined();
  expect(g.vision.seen).toBe(1);
});

it('sorts the runner, guards and cargo by floor position regardless of submission order', () => {
  const order: string[] = [];
  const draw = depthQueue();
  draw.add(pt(4, 4), () => order.push('watch'));
  draw.add(pt(3, 3), () => order.push('runner'));
  draw.add(pt(2, 2), () => order.push('patrol'));
  draw.add(pt(2, 3), () => order.push('case'));
  draw.paint();
  expect(order).toEqual(['patrol', 'case', 'runner', 'watch']);
});

it('shares a light curve and preview clock and disables the empty cabinet', () => {
  const g = samePost(true);
  g.player.pos = spareCard;
  const motion = new PropMotion();
  motion.update(g);
  g.time += .55;
  motion.update(g);
  expect(nearby(g)).toBe(fixtures.cabinet);
  expect(motion.cue('cabinet')).toBe(1);
  expect(motion.cue('relay')).toBe(0);
  const light = fixtures.cabinet.light(g, 1, 'cabinet');
  expect(light?.alpha).toBeGreaterThan(0);
  expect(fixtures.locker.light(g, 1, 'locker', false, spareCard)).toEqual(light);
  expect(fixtures.purge.light(g, 1, 'purge', false, spareCard)).toEqual(light);
  const screen = (p: typeof spareCard) => pt(p.x*100, p.y*100);
  expect(hitPanel(g, screen(cardMount.p), screen, .25)).toBe(fixtures.cabinet);
  fixtures.cabinet.activate(g);
  expect(g.bay.cabinet.collecting).toBe(true);
  g.advanceFrame(.6);
  expect(g.vault.hasCard).toBe(true);
  expect(fixtures.cabinet.light(g, 1)).toBeUndefined();
  expect(hitPanel(g, screen(cardMount.p), screen, .25)).toBeUndefined();
});

it('pairs each plan marker with a control and resolves overlapping taps to the closest panel', () => {
  const g = samePost(true);
  const screen = (p: typeof spareCard) => pt(p.x*6, p.y*6);
  const relay = hitPanel(g, screen(machines.relay.panel), screen, .1);
  expect(relay).toBe(fixtures.relay);
  relay!.activate(g);
  expect(g.bay.order).toBe('relay');
  expect(g.player.route.at(-1)).toEqual(machines.relay.at);
  for (const room of ['bay','hall'] as const) {
    const plan = missionMap(g, room);
    for (let i=0; i<6; i++) expect(plan.split(`data-stop="${i}"`)).toHaveLength(3);
  }
});

it.each([0, 1])('alerts the closest available guard, independently of role %i', index => {
  const g = samePost(false);
  const close = g.guards[index], far = g.guards[1-index];
  far.pos = pt(5, 4);
  expect(g.events.noise(pt(5, 2), 3)).toBe(true);
  expect(close.heardAt).toBe(g.time);
  expect(far.heardAt).toBe(-Infinity);
  expect(g.events.noise(pt(5, 2), 3, true)).toBe(false);
  close.inside = true;
  expect(g.events.noise(pt(5, 4), 3)).toBe(true);
  expect(far.heardAt).toBe(g.time);
});

it.each([true, false])('reacts to footsteps behind the guard in receiving, quiet=%s', quiet => {
  const g = new Game();
  g.startBayPractice();
  const w = g.watch!;
  w.wait = 10;
  g.player.quiet = quiet;
  // The desk faces the wall. Approach from behind without entering the cone.
  g.player.pos = pt(5, 2);
  expect(g.player.go(pt(6, 2))).toBe(true);
  g.advanceFrame(.64);
  expect(g.player.pos).toEqual(pt(6, 2));
  expect(Number.isFinite(w.heardAt)).toBe(!quiet);
  expect(g.patrolGuard.heardAt).toBe(-Infinity);
  g.advanceFrame(.7);
  expect(!!w.pursuit).toBe(!quiet);
});
