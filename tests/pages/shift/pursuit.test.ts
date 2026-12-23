import { expect, it } from 'vitest';
import { Game, pace, pt, receivingDoor, type Mod } from '../../../src/pages/shift/game';

function start(mods: Mod[] = []) {
  const g = new Game(mods, false, { radio: false });
  g.started = true;
  return g;
}

function spotted(inside: boolean) {
  const g = start();
  if (inside) {
    g.advanceFrame(12 * pace);
    g.inReceiving = true;
    g.pos = receivingDoor.room;
  } else {
    g.advanceFrame(pace);
    g.go(pt(4, 4));
  }
  for (let i = 0; i < 1800 && !g.localChase && !g.outcome; i++) g.tick(1 / 60);
  expect(g.inReceiving).toBe(inside);
  expect(g.localChase?.reaction).toBeGreaterThan(0);
  expect(g.seen).toBe(1);
  return g;
}

it.each([false, true])('requires sustained physical contact for detention, inside=%s', inside => {
  const g = spotted(inside);
  const position = inside ? g.watch!.pos : g.guard;
  g.advanceFrame(.3);
  expect(g.outcome).toBe('');
  expect(inside ? g.watch!.pos : g.guard).toEqual(position);
  g.advanceFrame(4);
  expect(g.detained).toBe(true);
  expect(g.chaseDistance).toBeLessThan(.7);
  expect(g.audio).not.toContain('shot');
  expect(g.fired).toBeUndefined();
  expect(g.seen).toBe(1);
});

it('lets Ren double back behind the warehouse stack and resume play', () => {
  const g = spotted(false);
  g.go(pt(4, 7));
  g.go(pt(6, 7), true);
  g.go(pt(6, 5), true);
  g.advanceFrame(2);
  expect(g.pursuit?.lost).toBeGreaterThan(0);
  expect(g.pursuit?.last).not.toEqual(g.pos);
  g.advanceFrame(3);
  expect(g.pursuit).toBeUndefined();
  expect(g.mode).toBe('patrol');
  expect(g.go(pt(7, 5))).toBe(true);
  expect(g.outcome).toBe('');
});

it('loses the attendant behind the receiving rack and keeps both patrols independent', () => {
  const g = spotted(true);
  const w = g.watch!;
  g.advanceFrame(.22);
  g.interact('rail');
  g.advanceFrame(1.7);
  expect(w.pursuit?.lost).toBeGreaterThan(0);
  expect(g.pursuit).toBeUndefined();
  const last = w.pursuit!.last;
  expect(g.go(pt(4, 2))).toBe(true);
  g.advanceFrame(1);
  expect(w.pursuit?.last).toEqual(last);
  expect(w.pursuit?.last).not.toEqual(g.pos);
  const snapshot = JSON.stringify(w);
  g.forecast();
  expect(JSON.stringify(w)).toBe(snapshot);
  g.advanceFrame(2.5);
  expect(g.localChase).toBeUndefined();
  expect(g.outcome).toBe('');
  expect(g.seen).toBe(1);
  g.collectSpare();
  g.advanceFrame(2.4);
  expect(g.hasCard).toBe(true);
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
  g.hasTen = w.passStolen = true;
  g.pos = receivingDoor.hall;
  g.tick(.02);
  expect(w.pursuit).toBeDefined();
  g.approachReceiving();
  g.advanceFrame(.5);
  expect(g.inReceiving).toBe(true);
  expect(w.pursuit?.last).toEqual(receivingDoor.hall);
  expect(g.localChase).toBeUndefined();
  g.advanceFrame(4);
  expect(w.inside).toBe(false);
  expect(w.pursuit).toBeUndefined();
  expect(g.outcome).toBe('');
});

it('uses the last chance once instead of starting the first chase', () => {
  const g = start(['chance']);
  g.pos = pt(4, 3);
  g.tick(.01);
  expect(g.cloakLeft).toBeGreaterThan(0);
  expect(g.localChase).toBeUndefined();
  expect(g.seen).toBe(0);
  expect(g.chanceReady).toBe(false);
});

it('lets the patrol leave a vault closed behind it after a chase', () => {
  const g = start();
  expect(g.open).toBe(false);
  expect(g.patrolReturnStep(pt(2, 2), pt(2, 3))).toEqual(pt(2, 3));
  expect(g.open).toBe(true);
});

it('catches a running target before the next corner if Ren hesitates', () => {
  const g = spotted(false);
  g.advanceFrame(.22);
  g.go(pt(4, 7));
  g.go(pt(6, 7), true);
  g.go(pt(6, 5), true);
  g.advanceFrame(3);
  expect(g.detained).toBe(true);
  expect(g.route.length).toBeGreaterThan(0);
});
