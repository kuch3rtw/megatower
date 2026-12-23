import { expect, it } from 'vitest';
import { Game, fixed, pt, receivingCase, receivingDoor, type Mod } from '../../../src/pages/shift/game';
import { hitsCase } from '../../../src/pages/shift/vaultTap';

function mission(kit: Mod[] = []) {
  const g = new Game(kit, false, { staffed: false, cargoInBay: true });
  g.started = true;
  return g;
}

function finishWalk(g: Game) {
  for (let i = 0; i < 1200 && (g.route.length || g.crossingRequested) && !g.outcome; i++)
    g.tick(1 / 60);
  expect(g.route).toHaveLength(0);
  expect(g.outcome).toBe('');
}

function enter(kit: Mod[] = []) {
  const g = mission(kit);
  g.advanceFrame(4);
  g.approachReceiving();
  finishWalk(g);
  g.advanceFrame(g.doorDuration);
  expect(g.inReceiving).toBe(true);
  return g;
}

function pickup(g: Game, shortcut: boolean) {
  if (shortcut) {
    g.interact('rail');
    finishWalk(g);
    expect(g.pos).toEqual(pt(2, 3));
  }
  g.interact('case');
  expect(g.route.some(p => p.x === 0)).toBe(!shortcut);
  finishWalk(g);
  expect(g.cargo).toBe(true);
  g.advanceFrame(0.55);
}

it.each([
  { shortcut: true, delay: 9 },
  { shortcut: true, delay: 11 },
  { shortcut: false, delay: 6 },
])('evacuates without implants via shortcut=$shortcut, delay=$delay', ({ shortcut, delay }) => {
  const g = enter();
  pickup(g, shortcut);
  if (shortcut) {
    g.interact('rail');
    finishWalk(g);
    expect(g.pos).toEqual(pt(2, 4));
    expect(g.cargo).toBe(true);
  }
  g.advanceFrame(0.6);
  g.quiet = true;
  g.go(receivingDoor.room);
  expect(g.route.some(p => p.x === 0)).toBe(!shortcut);
  finishWalk(g);
  g.advanceFrame(delay);
  expect(g.thresholdWatched).toBe(false);
  g.approachReceiving();
  finishWalk(g);
  expect(g.inReceiving).toBe(false);
  expect(g.cargo).toBe(true);
  g.advanceFrame(0.45);
  g.interact('lift');
  finishWalk(g);
  expect(g.departing).toBe(true);
  g.advanceFrame(2);
  expect(g.outcome).toBe('won');
  expect(g.seen).toBe(0);
  expect(g.use('lift')).toBe(false);
});

it('isolates the empty cradle, the staffed warehouse and the lift without cargo', () => {
  const g = mission(['magnet']);
  expect(g.canPickUp).toBe(false);
  expect(g.sensorsArmed).toBe(false);
  expect(hitsCase(g, fixed.case, p => p, 1)).toBe(false);
  g.pos = pt(1, -1);
  expect(g.use('case', true)).toBe(false);
  g.advanceFrame(0.5);
  expect(g.alarm).toBe(false);
  const warehouse = new Game();
  expect(warehouse.parcel.kind).toBe('home');
  expect(warehouse.sensorsArmed).toBe(true);
  const empty = mission();
  expect(empty.use('lift')).toBe(true);
  expect(empty.departing).toBe(false);
});

it('keeps the only case where dropped, including at the threshold, and resets cleanly', () => {
  const g = enter(['magnet']);
  pickup(g, false);
  g.go(receivingDoor.room);
  finishWalk(g);
  expect(g.dropCase()).toBe(true);
  g.advanceFrame(12);
  expect(g.parcel).toEqual({ kind: 'floor', receiving: true, p: receivingDoor.room });
  expect(g.mode).toBe('patrol');
  g.approachReceiving();
  finishWalk(g);
  expect(g.inReceiving).toBe(false);
  expect(g.canPickUp).toBe(false);
  expect(g.use('case', true)).toBe(false);
  g.advanceFrame(g.doorDuration);
  g.approachReceiving();
  finishWalk(g);
  g.advanceFrame(g.doorDuration);
  expect(g.use('case')).toBe(true);
  g.advanceFrame(0.6);
  g.approachReceiving();
  finishWalk(g);
  expect(g.inReceiving).toBe(false);
  expect(g.dropCase()).toBe(false);
  g.advanceFrame(g.doorDuration);
  expect(g.dropCase()).toBe(true);
  expect(g.parcel).toEqual({ kind: 'floor', p: receivingDoor.hall });
  expect(g.use('case')).toBe(true);
  const retry = mission();
  expect(retry.parcel).toEqual({ kind: 'floor', receiving: true, p: receivingCase });
  expect(retry.inReceiving).toBe(false);
});

it('uses local geometry for implants and retains cooldowns through the door', () => {
  const g = enter(['blink', 'magnet']);
  // Time the return so the patrol has cleared the warehouse landing.
  g.advanceFrame(1.25);
  expect(g.canBlink(pt(2, 3))).toBe(true);
  expect(g.canBlink(pt(3, 4))).toBe(false);
  expect(g.canBlink(pt(2, 7))).toBe(false);
  expect(g.use('cart', true)).toBe(false);
  expect(g.blink(pt(2, 4))).toBe(true);
  expect(g.use('case', true)).toBe(true);
  const ready = { ...g.ready };
  g.approachReceiving();
  finishWalk(g);
  expect(g.inReceiving).toBe(false);
  expect(g.ready).toEqual(ready);
  expect(g.activate('blink')).toBe(false);
  expect(g.cargo).toBe(true);
});

it('allows aborting the loaded jump and retrieving the landed case without alerting the warehouse', () => {
  const g = enter();
  pickup(g, true);
  g.interact('rail');
  g.advanceFrame(0.5);
  expect(g.beforeVault).toBe(true);
  expect(g.parcel.kind).toBe('flight');
  g.stop();
  g.advanceFrame(1);
  expect(g.parcel).toEqual({ kind: 'floor', receiving: true, p: pt(2, 4) });
  expect(g.caseAcrossRail).toBe(true);
  g.interact('case');
  finishWalk(g);
  expect(g.cargo).toBe(true);
  expect(g.mode).toBe('patrol');
});

it('only executes a paused pickup order when time resumes', () => {
  const g = enter();
  const time = g.time;
  g.interact('case', true);
  g.advanceFrame(0);
  expect(g.time).toBe(time);
  expect(g.cargo).toBe(false);
  expect(g.queued?.id).toBe('case');
  finishWalk(g);
  expect(g.cargo).toBe(true);
});
