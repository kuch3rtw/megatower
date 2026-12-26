import { expect, it } from 'vitest';
import { Game, fixed, pt, receivingCase, receivingDoor, type Mod } from '../../../src/entities/shift';
import { hitsCase } from '../../../src/pages/shift/vaultTap';

function mission(kit: Mod[] = []) {
  const g = new Game(kit, false, { staffed: false, cargoInBay: true });
  g.started = true;
  return g;
}

function finishWalk(g: Game) {
  for (let i = 0; i < 1200 && (g.player.route.length || g.door10.crossingRequested) && !g.outcome; i++)
    g.tick(1 / 60);
  expect(g.player.route).toHaveLength(0);
  expect(g.outcome).toBe('');
}

function enter(kit: Mod[] = []) {
  const g = mission(kit);
  g.advanceFrame(4);
  g.transfer.approach();
  finishWalk(g);
  g.advanceFrame(g.door10.duration);
  expect(g.door10.inside).toBe(true);
  g.player.quiet = false;
  return g;
}

function pickup(g: Game, shortcut: boolean) {
  if (shortcut) {
    g.actions.interact('rail');
    finishWalk(g);
    expect(g.player.pos).toEqual(pt(2, 3));
  }
  g.actions.interact('case');
  expect(g.player.route.some(p => p.x === 0)).toBe(!shortcut);
  finishWalk(g);
  expect(g.cargo.carried).toBe(true);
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
    g.actions.interact('rail');
    finishWalk(g);
    expect(g.player.pos).toEqual(pt(2, 4));
    expect(g.cargo.carried).toBe(true);
  }
  g.advanceFrame(0.6);
  g.player.quiet = true;
  g.player.go(receivingDoor.room);
  expect(g.player.route.some(p => p.x === 0)).toBe(!shortcut);
  finishWalk(g);
  g.advanceFrame(delay);
  expect(g.door10.thresholdWatched).toBe(false);
  g.transfer.approach();
  finishWalk(g);
  expect(g.door10.inside).toBe(false);
  expect(g.cargo.carried).toBe(true);
  g.advanceFrame(0.45);
  g.actions.interact('lift');
  finishWalk(g);
  expect(g.lift.departing).toBe(true);
  g.advanceFrame(2);
  expect(g.outcome).toBe('won');
  expect(g.vision.seen).toBe(0);
  expect(g.actions.use('lift')).toBe(false);
});

it('isolates the empty cradle, the staffed warehouse and the lift without cargo', () => {
  const g = mission(['magnet']);
  expect(g.cargo.canPickUp).toBe(false);
  expect(g.security.sensorsArmed).toBe(false);
  expect(hitsCase(g, fixed.case, p => p, 1)).toBe(false);
  g.player.pos = pt(1, -1);
  expect(g.actions.use('case', true)).toBe(false);
  g.advanceFrame(0.5);
  expect(g.security.alarm).toBe(false);
  const warehouse = new Game();
  expect(warehouse.cargo.parcel.kind).toBe('home');
  expect(warehouse.security.sensorsArmed).toBe(true);
  const empty = mission();
  expect(empty.actions.use('lift')).toBe(false);
  expect(empty.events.pulse).toBeUndefined();
  expect(empty.lift.canReturn).toBe(true);
  expect(empty.lift.departing).toBe(false);
});

it('keeps the only case where dropped, including at the threshold, and resets cleanly', () => {
  const g = enter(['magnet']);
  pickup(g, false);
  g.player.go(receivingDoor.room);
  finishWalk(g);
  expect(g.cargo.drop()).toBe(true);
  g.advanceFrame(12);
  expect(g.cargo.parcel).toEqual({ kind: 'floor', receiving: true, p: receivingDoor.room });
  expect(g.patrol.mode).toBe('patrol');
  g.transfer.approach();
  finishWalk(g);
  expect(g.door10.inside).toBe(false);
  expect(g.cargo.canPickUp).toBe(false);
  expect(g.actions.use('case', true)).toBe(false);
  g.advanceFrame(g.door10.duration);
  g.transfer.approach();
  finishWalk(g);
  g.advanceFrame(g.door10.duration);
  expect(g.actions.use('case')).toBe(true);
  g.advanceFrame(0.6);
  g.transfer.approach();
  finishWalk(g);
  expect(g.door10.inside).toBe(false);
  expect(g.cargo.drop()).toBe(false);
  g.advanceFrame(g.door10.duration);
  expect(g.cargo.drop()).toBe(true);
  expect(g.cargo.parcel).toEqual({ kind: 'floor', p: receivingDoor.hall });
  expect(g.actions.use('case')).toBe(true);
  const retry = mission();
  expect(retry.cargo.parcel).toEqual({ kind: 'floor', receiving: true, p: receivingCase });
  expect(retry.door10.inside).toBe(false);
});

it('uses local geometry for implants and retains cooldowns through the door', () => {
  const g = enter(['blink', 'magnet']);
  // Time the return so the patrol has cleared the warehouse landing.
  g.advanceFrame(1.25);
  expect(g.equipment.canBlink(pt(2, 3))).toBe(true);
  expect(g.equipment.canBlink(pt(3, 4))).toBe(false);
  expect(g.equipment.canBlink(pt(2, 7))).toBe(false);
  expect(g.actions.use('cart', true)).toBe(false);
  expect(g.equipment.blink(pt(2, 4))).toBe(true);
  expect(g.actions.use('case', true)).toBe(true);
  const ready = { ...g.equipment.ready };
  g.transfer.approach();
  finishWalk(g);
  expect(g.door10.inside).toBe(false);
  expect(g.equipment.ready).toEqual(ready);
  expect(g.equipment.activate('blink')).toBe(false);
  expect(g.cargo.carried).toBe(true);
});

it('allows aborting the loaded jump and retrieving the landed case without alerting the warehouse', () => {
  const g = enter();
  pickup(g, true);
  g.actions.interact('rail');
  g.advanceFrame(0.5);
  expect(g.passages.beforeVault).toBe(true);
  expect(g.cargo.parcel.kind).toBe('flight');
  g.player.stop();
  g.advanceFrame(1);
  expect(g.cargo.parcel).toEqual({ kind: 'floor', receiving: true, p: pt(2, 4) });
  expect(g.cargo.acrossRail).toBe(true);
  g.actions.interact('case');
  finishWalk(g);
  expect(g.cargo.carried).toBe(true);
  expect(g.patrol.mode).toBe('patrol');
});

it('only executes a paused pickup order when time resumes', () => {
  const g = enter();
  const time = g.time;
  g.actions.interact('case', true);
  g.advanceFrame(0);
  expect(g.time).toBe(time);
  expect(g.cargo.carried).toBe(false);
  expect(g.player.queued?.id).toBe('case');
  finishWalk(g);
  expect(g.cargo.carried).toBe(true);
});

it('allows leaving an empty platform only after arrival and records no outcome',()=>{
  const g=new Game([]);
  g.lift.board();
  expect(g.lift.returnEmpty()).toBe(false);
  g.advanceFrame(5);
  expect(g.lift.returnEmpty()).toBe(true);
  expect(g.lift.returned).toBe(false);
  expect(g.lift.returnEmpty()).toBe(false);
  g.advanceFrame(5);
  expect(g.lift.returned).toBe(true);
  expect(g.outcome).toBe('');
});

it('refuses an empty descent off the deck or under observation',()=>{
  const g=mission();
  const start=g.player.pos;
  g.player.pos=pt(1,1);
  expect(g.lift.returnEmpty()).toBe(false);
  g.player.pos=start;
  g.patrolGuard.suspicion=.5;
  expect(g.lift.returnEmpty()).toBe(false);
  expect(g.lift.departing).toBe(false);
});
