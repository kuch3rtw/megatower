import { expect, it } from 'vitest';
import { forecastPatrol, Game, pace, pt, receivingDoor, type Mod } from '../../../src/entities/shift';

function start(mods: Mod[] = []) {
  const g = new Game(mods, false, { radio: false });
  g.player.quiet = false;
  g.started = true;
  return g;
}

function spotted(inside: boolean) {
  const g = start();
  if (inside) {
    g.advanceFrame(12 * pace);
    g.door10.inside = true;
    g.player.pos = receivingDoor.room;
  } else {
    g.advanceFrame(pace);
    g.player.go(pt(4, 4));
  }
  for (let i = 0; i < 1800 && !g.chase.local && !g.outcome; i++) g.tick(1 / 60);
  expect(g.door10.inside).toBe(inside);
  expect(g.chase.local?.reaction).toBeGreaterThan(0);
  expect(g.vision.seen).toBe(1);
  return g;
}

it.each([false, true])('requires sustained physical contact for detention, inside=%s', inside => {
  const g = spotted(inside);
  const position = inside ? g.watch!.pos : g.patrolGuard.pos;
  g.advanceFrame(.3);
  expect(g.outcome).toBe('');
  expect(inside ? g.watch!.pos : g.patrolGuard.pos).toEqual(position);
  g.advanceFrame(4);
  expect(g.chase.detained).toBe(true);
  expect(g.chase.distance).toBeLessThan(.7);
  expect(g.events.audio).not.toContain('shot');
  expect(g.aim.fired).toBeUndefined();
  expect(g.vision.seen).toBe(1);
});

it('lets Ren double back behind the warehouse stack and resume play', () => {
  const g = start();
  g.watch!.inside = true;
  g.watch!.talking = false;
  g.patrolGuard.pos = pt(3, 3);
  g.patrolGuard.heading = 0;
  g.patrolGuard.wait = 3;
  g.player.pos = pt(2, 7);
  for (let i = 0; i < 100 && !g.chase.local; i++) g.tick(1 / 60);
  expect(g.chase.local).toBeDefined();
  g.player.go(pt(3, 8));
  g.player.go(pt(5, 9), true);
  g.advanceFrame(1.25);
  expect(g.patrolGuard.pursuit?.lost).toBeGreaterThan(0);
  expect(g.patrolGuard.pursuit?.last).not.toEqual(g.player.pos);
  g.advanceFrame(4);
  expect(g.patrolGuard.pursuit).toBeUndefined();
  expect(g.patrol.mode).toBe('patrol');
  expect(g.player.go(pt(8, 5))).toBe(true);
  expect(g.outcome).toBe('');
});

it('loses the attendant behind the receiving rack and keeps both patrols independent', () => {
  const g = spotted(true);
  const w = g.watch!;
  g.advanceFrame(.22);
  g.actions.interact('rail');
  g.advanceFrame(1.7);
  expect(w.pursuit?.lost).toBeGreaterThan(0);
  expect(g.patrolGuard.pursuit).toBeUndefined();
  const last = w.pursuit!.last;
  expect(g.player.go(pt(4, 2))).toBe(true);
  g.advanceFrame(1);
  expect(w.pursuit?.last).toEqual(last);
  expect(w.pursuit?.last).not.toEqual(g.player.pos);
  const snapshot = JSON.stringify(w);
  forecastPatrol(g);
  expect(JSON.stringify(w)).toBe(snapshot);
  g.advanceFrame(2.5);
  expect(g.chase.local).toBeUndefined();
  expect(g.outcome).toBe('');
  expect(g.vision.seen).toBe(1);
  g.bay.collectSpare();
  g.advanceFrame(2.4);
  expect(g.vault.hasCard).toBe(true);
  expect(w.inside).toBe(false);
});

it('does not follow a runner through door 10 or transfer coordinates', () => {
  const g = start();
  const w = g.watch!;
  w.talking = false;
  w.pos = pt(4, 1);
  w.heading = Math.PI / 2;
  w.wait = 4;
  w.step = 10;
  w.suspicion = .99;
  g.door10.hasTen = w.passStolen = true;
  g.player.pos = receivingDoor.hall;
  g.tick(.02);
  expect(w.pursuit).toBeDefined();
  g.transfer.approach();
  g.advanceFrame(.5);
  expect(g.door10.inside).toBe(true);
  expect(w.pursuit?.last).toEqual(receivingDoor.hall);
  expect(g.chase.local).toBeUndefined();
  g.advanceFrame(4);
  expect(w.inside).toBe(false);
  expect(w.pursuit).toBeUndefined();
  expect(g.outcome).toBe('');
});

it('uses the last chance once instead of starting the first chase', () => {
  const g = start(['chance']);
  g.player.pos = pt(4, 3);
  g.tick(.01);
  expect(g.equipment.cloakLeft).toBeGreaterThan(0);
  expect(g.chase.local).toBeUndefined();
  expect(g.vision.seen).toBe(0);
  expect(g.equipment.chanceReady).toBe(false);
});

it('lets the patrol leave a vault closed behind it after a chase', () => {
  const g = start();
  expect(g.vault.open).toBe(false);
  expect(g.guardRoutes.returnStep(pt(2, 2), pt(2, 3))).toEqual(pt(2, 3));
  expect(g.vault.open).toBe(true);
});

it('catches a running target before the next corner if Ren hesitates', () => {
  const g = spotted(false);
  g.advanceFrame(.22);
  g.player.go(pt(4, 7));
  g.player.go(pt(6, 7), true);
  g.player.go(pt(6, 5), true);
  g.advanceFrame(3);
  expect(g.chase.detained).toBe(true);
  expect(g.player.route.length).toBeGreaterThan(0);
});
