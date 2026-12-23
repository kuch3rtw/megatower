import { expect, it } from 'vitest';
import {
  Game,
  mods,
  liftDrop,
  relay,
  relayDepth,
  duct,
  receivingOrigin,
  ventilation,
  pt,
  dist,
  fixed,
  path,
  ray,
  pace,
  seconds,
  clear,
  type Item,
  type Mod,
} from '../../../src/pages/shift/game';
function mission(loadout: Mod[] = [], armor = false) {
  const game = new Game(loadout, armor, { staffed: false });
  game.started = true;
  game.quiet = true;
  return game;
}
function wait(g: Game, seconds: number) {
  for (let n = 0; n < Math.round(seconds * 60); n++) g.tick(1 / 60);
}
// Detection scenarios start after the guard turns to the aisle.
function watchingLift(loadout: Mod[] = [], armor = false) {
  const g = mission(loadout, armor);
  wait(g, 2);
  return g;
}
function walk(g: Game, x: number, y: number) {
  expect(g.go(pt(x, y))).toBe(true);
  for (let n = 0; g.route.length && !g.outcome && n < 1200; n++) g.tick(1 / 60);
}
function use(g: Game, id: Item, magnet = false) {
  wait(g, 0.3);
  expect(g.use(id, magnet)).toBe(true);
  wait(g, 0.3);
  if (g.departing) wait(g, 1.5);
}
function arriveAtRelay(g: Game) {
  for (let n = 0; n < 900 && !g.outcome && (g.route.length || g.relayOrder || g.cutting); n++) g.tick(1 / 60);
}
function moveBarrel(g: Game) {
  g.interact('barrel');
  arriveAtRelay(g);
  wait(g, 0.6);
  expect(g.canService).toBe(true);
}
function maskScrape(g: Game) {
  g.interact('cart');
  arriveAtRelay(g);
  wait(g, 0.27);
}
// The panel is two steps past the bend each way. Adjust the starting
// waits to preserve the same patrol phase after the round trip in B1.
const extraCableTime = 4 * Math.ceil(60 / 1.94) / 60;
function service(g: Game) {
  moveBarrel(g);
  g.interact('service');
  arriveAtRelay(g);
  expect(g.inRelay).toBe(true);
  expect(g.security).toBe('armed');
  g.operateRelay('wires');
  arriveAtRelay(g);
  expect(g.security).toBe('off');
  wait(g, .23);
  g.operateRelay('exit');
  arriveAtRelay(g);
  expect(g.inRelay).toBe(false);
  expect(g.pos).toEqual(fixed.service);
}
it('starts facing the rack, then scans the lift behind real cover', () => {
  const g = mission();
  expect(g.checkingRack).toBe(true);
  expect(g.sees(pt(6, 6))).toBe(false);
  wait(g, 2);
  expect(g.sees(pt(6, 6))).toBe(true);
  expect(g.sees(g.pos)).toBe(false);
  expect(ray(g, g.guard, g.pos)).toBe(false);
  // A guard outflanking the stack sees Ren even with no player input.
  g.guard = pt(6, 5);
  g.heading = 0;
  wait(g, 0.72);
  expect(g.trail).toHaveLength(1);
  expect(g.mode).toBe('aim');
});
it('gives time to observe from the lift, but punishes a blind rush', () => {
  const g = mission();
  wait(g, 63);
  expect(g.seen).toBe(0);
  expect(g.outcome).toBe('');
  const hurry = mission();
  walk(hurry, 2, 3);
  expect(hurry.outcome).toBe('lost');
});
it('the same one-tap route fails on the return if started early and works after waiting', () => {
  function run(delay: number, push = true) {
    const g = mission();
    g.hasCard = g.cabinet.empty = true;
    if (push) maskScrape(g);
    else wait(g, 21); // The patrol is out of earshot at this point.
    service(g);
    expect(g.doorLocked).toBe(false);
    wait(g, delay);
    walk(g, 1, 6);
    if (delay === 4.8 - extraCableTime) expect(g.seen).toBe(0);
    function tap(id: Item) {
      wait(g, 0.3);
      g.interact(id);
      for (let n = 0; g.route.length && !g.outcome && n < 1200; n++) g.tick(1 / 60);
    }
    tap('door');
    expect(g.open).toBe(true);
    tap('case');
    expect(g.cargo).toBe(true);
    wait(g, 0.3);
    walk(g, 2, 3);
    if (g.outcome) return g;
    tap('door');
    expect(g.open).toBe(false);
    tap('lift');
    if (g.departing) wait(g, 1.5);
    return g;
  }
  const early = run(4.8 - extraCableTime);
  expect(early.outcome).toBe('lost');
  expect(early.seen).toBe(1);
  const timed = run(7.3 - extraCableTime, false);
  expect(timed.outcome).toBe('won');
  expect(timed.seen).toBe(0);
  const g = run(5.2 - extraCableTime);
  expect(g.outcome).toBe('won');
  expect(g.seen).toBe(0);
});
function stealAtDoor() {
  const g = mission();
  walk(g, 2, 6);
  wait(g, 0.8);
  walk(g, 2, 4);
  wait(g, 1.25);
  expect(g.guard).toEqual(pt(2, 3));
  expect(g.cardCheck).toBe(1);
  expect(g.stealCard()).toBe(false);
  expect(g.open).toBe(true);
  expect(g.sensorsArmed).toBe(false);
  wait(g, 1);
  expect(g.stealCard()).toBe(true);
  expect(g.stealCard()).toBe(false);
  expect(g.effect?.kind).toBe('steal');
  expect(g.open).toBe(false);
  expect(g.guardHasCard).toBe(false);
  return g;
}

it('allows a clean empty-kit extraction with a stolen pass and no hatch, but the guard still blocks the door', () => {
  const rush = stealAtDoor();
  rush.interact('door');
  wait(rush, 1);
  expect(rush.outcome).toBe('');
  expect(rush.pos).toEqual(pt(2, 4));
  expect(rush.queued).toBeUndefined();
  expect(rush.msg).toContain('Дай ему отойти');
  expect(rush.security).toBe('armed');

  const g = stealAtDoor();
  wait(g, 1.7);
  g.interact('door');
  arriveAtRelay(g);
  expect(g.open).toBe(true);
  expect(g.security).toBe('off');
  expect(g.effect?.kind).toBe('scan');
  expect(g.mode).toBe('patrol');
  wait(g, 0.55);
  g.interact('case');
  arriveAtRelay(g);
  expect(g.cargo).toBe(true);
  wait(g, 0.45);
  g.interact('lift');
  arriveAtRelay(g);
  wait(g, 1.6);
  expect(g.outcome).toBe('won');
  expect(g.seen).toBe(0);
  expect(g.barrel).toBe(fixed.service);
  expect(g.wireCutAt).toBe(Infinity);
  const retry = mission();
  expect(retry.hasCard).toBe(false);
  expect(retry.sensorsArmed).toBe(true);
  expect(retry.open).toBe(false);
});

it('accepts a single early theft order, waits for the pass and stops at the guard’s back', () => {
  const g = mission();
  walk(g, 2, 6);
  wait(g, 0.8);
  walk(g, 2, 5);
  wait(g, 1.4);
  expect(g.cardCheck).toBeGreaterThan(0);
  expect(g.theftStep).toEqual(pt(2, 4));
  g.requestTheft();
  wait(g, 0.65);
  expect(g.pos).toEqual(pt(2, 4));
  expect(g.preparingTheft).toBe(true);
  expect(g.hasCard).toBe(false);
  wait(g, 0.7);
  expect(g.hasCard).toBe(true);
  expect(g.preparingTheft).toBe(false);
  expect(g.detected).toBe(0);
  expect(g.open).toBe(false);
});

it.each(['cancel', 'move', 'turn', 'stand', 'leave'])(
  'drops a pending theft on %s without following the guard',
  (reason) => {
    const g = mission();
    wait(g, 5.6);
    g.pos = pt(2, 4);
    g.requestTheft();
    expect(g.preparingTheft).toBe(true);
    if (reason === 'cancel') g.requestTheft();
    if (reason === 'move') g.go(pt(2, 5));
    if (reason === 'turn') g.heading = Math.PI / 2;
    if (reason === 'stand') g.quiet = false;
    if (reason === 'leave') g.guard = pt(2.1, 3);
    wait(g, 1);
    expect(g.preparingTheft).toBe(false);
    expect(g.hasCard).toBe(false);
    expect(g.pos).toEqual(pt(2, reason === 'move' ? 5 : 4));
    expect(g.route).toEqual([]);
  },
);

it('cancels the old route when stealing mid-step, even on a collision course', () => {
  const g = mission();
  wait(g, 6.5);
  g.pos = pt(2, 4);
  g.go(pt(1, 3));
  wait(g, 0.12);
  expect(g.pos.y).toBeLessThan(4);
  g.requestTheft();
  wait(g, 0.6);
  expect(g.hasCard).toBe(true);
  expect(g.pos).toEqual(pt(2, 4));
  expect(g.route).toEqual([]);
  expect(g.outcome).toBe('');
});

it('brakes instead of running into a guard who turned before the tap ended', () => {
  const g = mission();
  wait(g, 6.5);
  g.pos = pt(2, 4);
  g.go(pt(1, 3));
  wait(g, 0.12);
  g.heading = Math.PI / 2;
  g.requestTheft();
  expect(g.hasCard).toBe(false);
  expect(g.preparingTheft).toBe(false);
  expect(g.route).toEqual([pt(2, 4)]);
});

it('can also take the pass during the paperwork stop and use the radio to cover the return', () => {
  const g = mission();
  wait(g, 13.5);
  walk(g, 5, 2);
  wait(g, 0.4);
  expect(g.guard).toEqual(pt(5, 1));
  expect(g.stealCard()).toBe(true);
  for (const id of ['radio', 'door', 'case', 'lift'] as const) {
    wait(g, id === 'lift' ? 1.5 : 0.5);
    g.interact(id);
    arriveAtRelay(g);
  }
  wait(g, 1.6);
  expect(g.outcome).toBe('won');
  expect(g.seen).toBe(0);
  expect(g.security).toBe('off');
});

it('checks posture, range, the current facing and physical barriers at the instant of theft', () => {
  const g = mission();
  g.guard = pt(4, 1);
  g.heading = Math.PI / 2;
  g.pos = pt(3, 1); // Sight crosses the railing, hands cannot.
  expect(g.stealCard()).toBe(false);
  g.guard = pt(2, 3);
  g.heading = 0;
  g.pos = pt(2, 2);
  expect(g.stealCard()).toBe(false);
  g.pos = pt(2, 4);
  expect(g.stealCard()).toBe(false);
  g.heading = Math.PI;
  g.quiet = false;
  expect(g.stealCard()).toBe(false);
  g.quiet = true;
  g.pos = pt(2, 5);
  expect(g.stealCard()).toBe(false);
  g.pos = pt(2, 4);
  expect(g.canSteal).toBe(true);
  g.heading = 0;
  expect(g.stealCard()).toBe(false);
  expect(g.hasCard).toBe(false);
  expect(g.route).toEqual([]);
});

it('requires a local scan and never clears a lockdown or alarm', () => {
  const g = mission(['magnet']);
  g.pos = pt(2, 4);
  g.hasCard = true;
  expect(g.use('door', true)).toBe(false);
  expect(g.open).toBe(false);
  expect(g.security).toBe('armed');
  expect(g.use('door')).toBe(false);
  g.pos = pt(2, 3);
  expect(g.use('door')).toBe(true);
  expect(g.security).toBe('off');
  expect(g.open).toBe(true);
  expect(g.use('door')).toBe(true);
  expect(g.open).toBe(false);
  expect(g.sensorsArmed).toBe(true);

  const locked = mission();
  locked.hasCard = true;
  locked.pos = pt(2, 3);
  locked.doorLocked = true;
  expect(locked.use('door')).toBe(false);
  expect(locked.open).toBe(false);
  expect(locked.security).toBe('armed');
  locked.doorLocked = false;
  locked.circuit = 'alarm';
  expect(locked.use('door')).toBe(true);
  expect(locked.alarm).toBe(true);
});

it('requires 09 on both sides and rearms the beams when Ren closes the shutter inside', () => {
  const g = mission(['magnet']);
  for (const y of [2, 3]) {
    g.pos = pt(2, y);
    expect(g.use('door')).toBe(false);
    expect(g.use('door', true)).toBe(false);
    expect(g.sensorsArmed).toBe(true);
    expect(g.open).toBe(false);
  }
  g.hasCard = true;
  expect(g.use('door')).toBe(true);
  expect(g.sensorsArmed).toBe(false);
  walk(g, 2, 2);
  expect(g.use('door')).toBe(true);
  wait(g, .25);
  expect(g.shutterTravel).toBeGreaterThan(0);
  expect(g.sensorsArmed).toBe(false);
  wait(g, .3);
  expect(g.shutterTravel).toBe(0);
  expect(g.sensorsArmed).toBe(true);
  expect(g.open).toBe(false);
  expect(g.use('door')).toBe(true);
  expect(g.sensorsArmed).toBe(false);
});

it('a magnetic run across the railing never opens the door', () => {
  const g = mission(['magnet']);
  wait(g, 19);
  walk(g, 4, 1);
  use(g, 'case', true);
  walk(g, 6, 7);
  use(g, 'lift');
  expect(g.open).toBe(false);
  expect(g.outcome).toBe('won');
});
it('a blink can skip entry, but walking out still requires 09', () => {
  const g = mission(['blink']);
  maskScrape(g);
  service(g);
  // Get out before the returning patrol sees the open shutter.
  wait(g, 3.5 - extraCableTime);
  walk(g, 4, 2);
  wait(g, 0.4);
  expect(g.blink(pt(2, 1))).toBe(true);
  expect(g.blink(pt(3, 1))).toBe(false);
  walk(g, 1, -1);
  use(g, 'case');
  walk(g, 2, 2);
  expect(g.use('door')).toBe(false);
  g.hasCard = true;
  use(g, 'door');
  walk(g, 6, 7);
  use(g, 'lift');
  expect(g.outcome).toBe('won');
});
it('distinguishes solid shutters, open doorways, sight over the rail, and floor access', () => {
  const g = mission(mods);
  g.pos = pt(2, 3);
  expect(g.blink(pt(2, 1))).toBe(false);
  expect(g.use('case', true)).toBe(false);
  expect(path(g, g.pos, pt(2, 1))).toBeUndefined();
  expect(g.use('door', true)).toBe(false);
  g.hasCard = true;
  expect(g.use('door')).toBe(true);
  expect(path(g, g.pos, pt(2, 1))).toHaveLength(2);
  expect(g.use('door', true)).toBe(true);
  expect(g.sensorsArmed).toBe(true);
  expect(ray(g, pt(4, 1), pt(3, 1))).toBe(true);
  expect(path(g, pt(4, 1), pt(3, 1))).toBeUndefined();
});
it('keeps the loadout binding and never auto-picks up an item', () => {
  const g = mission();
  g.pos = pt(4, 1);
  expect(g.use('case', true)).toBe(false);
  expect(g.blink(pt(2, 1))).toBe(false);
  expect(g.activate('optic')).toBe(false);
  expect(g.approach('case')).toBe(false);
  g.pos = pt(2, 1);
  wait(g, 1);
  expect(g.cargo).toBe(false);
  expect(g.use('lift')).toBe(false);
});
it('delays the radio lure and predicts its effects without changing the present', () => {
  const g = mission(['optic']);
  g.pos = pt(1, 6);
  expect(g.use('radio')).toBe(true);
  const forecast = g.forecast();
  expect(g.time).toBe(0);
  expect(g.mode).toBe('patrol');
  g.hidden = true;
  wait(g, 3.1);
  expect(g.mode).toBe('investigate');
  expect(g.target).toEqual(pt(1, 6));
  wait(g, 2.9);
  expect(dist(g.guard, forecast.at(-1)!)).toBeLessThan(0.35);
});
it('moves the cart along its rail, changing visibility and walking routes', () => {
  const g = mission(['magnet']);
  g.pos = pt(5, 5);
  expect(ray(g, pt(3, 4), pt(3, 6))).toBe(false);
  expect(g.use('cart', true)).toBe(true);
  expect(g.cart).toEqual(pt(4, 5));
  expect(ray(g, pt(3, 4), pt(3, 6))).toBe(true);
  expect(path(g, pt(3, 5), pt(4, 5))).toBeUndefined();
  expect(g.use('cart', false, 1)).toBe(false);
  expect(g.use('cart', false, -1)).toBe(false);
  g.pos = pt(2, 5);
  expect(g.magnetic('cart')).toBe(false);
  expect(g.use('cart', true)).toBe(false);
  expect(g.cart).toEqual(pt(4, 5));
});
it('allows the player to hide and directs the guard to restore power', () => {
  const g = mission();
  g.pos = pt(1, 4);
  expect(g.use('locker')).toBe(true);
  wait(g, 5);
  expect(g.hidden).toBe(true);
  expect(g.go(pt(1, 5))).toBe(true);
  expect(g.hidden).toBe(false);
  wait(g, 0.6);
  expect(g.pos).toEqual(pt(1, 5));
  g.pos = pt(7, 1);
  expect(g.use('light')).toBe(true);
  expect(g.power).toBe(false);
  expect(g.mode).toBe('repair');
  g.pos = pt(1, 4);
  g.hidden = true;
  wait(g, 11);
  expect(g.power).toBe(true);
});
it('keeps the case protected through a blackout, including while the guard is repairing the breaker', () => {
  const g = mission();
  g.pos = pt(7, 1);
  g.interact('light');
  expect(g.power).toBe(false);
  expect(g.mode).toBe('repair');
  expect(g.sensorsArmed).toBe(true);
  g.pos = pt(0, 0);
  g.tick(1 / 60);
  expect(g.alarm).toBe(true);
  expect(g.dispatchReport).toContain('Тревога');
});
it.each([true, false])('starts diagnostics only on arrival, including on backup power=%s', (power) => {
  const g = mission();
  g.power = power;
  g.pos = pt(6, 1);
  g.interact('computer');
  expect(g.route).toEqual([pt(5, 1)]);
  expect(g.diagnosticLeft).toBe(0);
  expect(g.sensorsArmed).toBe(true);
  for (let n = 0; g.route.length && !g.outcome && n < 120; n++) g.tick(1 / 60);
  expect(g.readingDispatch).toBe(true);
  expect(g.audio).toContain('terminal');
  expect(seconds(g.diagnosticLeft)).toBe(8);
  expect(g.sensorsArmed).toBe(false);
  expect(g.open).toBe(false);
  expect(g.power).toBe(power);
  expect(g.canShiftBarrel).toBe(true);
  expect(g.go(pt(6, 1))).toBe(true);
  wait(g, 0.25);
  const remaining = g.diagnosticLeft;
  g.interact('computer');
  expect(g.route.at(-1)).toEqual(pt(6, 1));
  expect(g.diagnosticLeft).toBe(remaining);
  expect(g.readingDispatch).toBe(false);
});
it('restores the beams after eight seconds of play and permits a fresh cycle', () => {
  const g = mission();
  // Keep the patrol out of sight while Ren waits through a full cycle.
  g.guard = pt(2, 4);
  g.heading = Math.PI;
  g.wait = 10;
  g.pos = pt(5, 1);
  g.interact('computer');
  for (let second = 8; second > 0; second--) {
    expect(g.diagnosticSeconds).toBe(second);
    for (let i = 0; i < 60; i++) g.advanceFrame(pace / 60);
  }
  expect(g.sensorsArmed).toBe(true);
  expect(g.diagnosticSeconds).toBe(0);
  expect(g.audio.filter((s) => s === 'countdown')).toHaveLength(3);
  expect(g.msg).toContain('снова активны');
  expect(g.missingReported).toBe(false);
  expect(g.alarm).toBe(false);
  g.interact('computer');
  expect(g.diagnosticSeconds).toBe(8);
  expect(mission().sensorsArmed).toBe(true);
});
it('trips the sensors at expiry inside the perimeter even when Ren is stationary', () => {
  const g = mission();
  g.pos = pt(5, 1);
  g.interact('computer');
  g.pos = pt(0, 0);
  g.wait = 10; // No overlapping badge check at the moment of expiry.
  wait(g, 8 * pace - 1 / 60);
  expect(g.alarm).toBe(false);
  g.tick(1 / 60);
  expect(g.alarm).toBe(true);
  g.pos = pt(5, 1);
  g.interact('computer');
  expect(g.alarm).toBe(true);
  expect(g.diagnosticLeft).toBe(0);
});
it('keeps the card override active while the door stays open past diagnostic expiry', () => {
  const g = mission();
  g.pos = pt(5, 1);
  g.hasCard = true;
  g.interact('computer');
  expect(g.canScanCard).toBe(true);
  expect(g.security).toBe('armed');
  g.pos = pt(2, 3);
  expect(g.use('door')).toBe(true);
  expect(g.security).toBe('off');
  expect(g.diagnosticLeft).toBe(0);
  g.pos = pt(5, 1);
  g.interact('computer');
  expect(g.dispatchReport).toContain('отключены');
  expect(g.diagnosticLeft).toBe(0);
  g.pos = pt(1, -1);
  g.interact('case');
  expect(g.cargo).toBe(true);
  wait(g, 9 * pace);
  expect(g.missingReported).toBe(false);
  expect(g.security).toBe('off');
});
it.each([false, true])(
  'reports the empty stand once at expiry, even on backup power (dropped: %s)',
  (drop) => {
    const g = mission();
    g.guard = pt(2, 4);
    g.wait = 20;
    g.power = false;
    g.pos = pt(5, 1);
    g.interact('computer');
    g.pos = pt(1, -1);
    g.interact('case');
    expect(g.cargo).toBe(true);
    if (drop) expect(g.dropCase()).toBe(true);
    g.pos = pt(2, -1); // Clear the perimeter before power returns.
    wait(g, 8 * pace - 1 / 60);
    g.forecast();
    expect(g.missingReported).toBe(false);
    expect(g.audio).not.toContain('radio');
    g.tick(1 / 60);
    expect(g.diagnosticLeft).toBe(0);
    expect(g.missingReported).toBe(true);
    expect(g.mode).toBe('intercept');
    expect(g.target).toEqual(pt(6, 6));
    expect(g.alarm).toBe(false);
    expect(g.seen).toBe(0);
    expect(g.noise(pt(1, 6), 10)).toBe(true);
    wait(g, 1);
    expect(g.mode).toBe('investigate');
    expect(g.audio.filter((s) => s === 'radio')).toHaveLength(1);
  },
);
it('leaves the lift after six seconds if no one is spotted', () => {
  const g = mission();
  g.pos = pt(2, -1);
  g.parcel = { kind: 'ren' };
  g.diagnosticLeft = 1 / 60;
  for (let i = 0; i < 900 && g.mode !== 'watchLift'; i++) g.tick(1 / 60);
  expect(g.mode).toBe('watchLift');
  expect(g.guard).toEqual(pt(6, 6));
  expect(seconds(g.wait)).toBeCloseTo(6);
  wait(g, 6 * pace + 0.1);
  expect(g.mode).toBe('patrol');
  expect(g.seen).toBe(0);
});
it('never breaks an existing line of fire to go to the lift', () => {
  const g = mission();
  g.guard = pt(4, 3);
  g.pos = pt(4, 2);
  g.heading = Math.PI;
  g.assign('aim', g.pos);
  g.shot = 0.7;
  g.diagnosticLeft = 1 / 60;
  g.parcel = { kind: 'ren' };
  g.tick(1 / 60);
  expect(g.mode).toBe('aim');
  expect(g.shot).toBeLessThan(0.7);
});
function diagnosticReturn(exit: 'rail' | 'door') {
  const g = mission();
  const tap = (id: Item) => {
    g.interact(id);
    arriveAtRelay(g);
  };
  g.hasCard = g.cabinet.empty = exit === 'door';
  wait(g, 3);
  tap('computer');
  const start = g.time;
  expect(g.diagnosticSeconds).toBe(8);
  wait(g, .3);
  tap('rail');
  wait(g, .3);
  tap('case');
  expect(seconds(g.time - start)).toBeCloseTo(5.36, 2);
  expect(g.cargo).toBe(true);
  expect(seconds(g.diagnosticLeft)).toBeCloseTo(8 - seconds(g.time - start));
  wait(g, .3);
  if (!g.hasCard) {
    g.interact('door');
    expect(g.route).toHaveLength(0);
    expect(g.msg).toContain('пропуск №09');
    wait(g, .3);
  }
  tap(exit);
  wait(g, .3);
  expect(g.open).toBe(g.hasCard);
  expect(g.sensorsArmed).toBe(!g.hasCard);
  expect(g.missingReported).toBe(true);
  expect(['intercept', 'watchLift']).toContain(g.mode);
  expect(g.seen).toBe(0);
  return g;
}
it.each(['rail', 'door'] as const)('intercepts a direct return after diagnostics via the %s', (exit) => {
  const g = diagnosticReturn(exit);
  g.interact('lift');
  arriveAtRelay(g);
  wait(g, 2);
  expect(g.outcome).toBe('lost');
  expect(g.seen).toBe(1);
  expect(g.alarm).toBe(false);
});
it.each(['rail', 'door'] as const)('allows a clean escape after diagnostics via the %s', (exit) => {
  const g = diagnosticReturn(exit);
  g.interact(exit === 'door' ? 'radio' : 'tunnel');
  arriveAtRelay(g);
  wait(g, .3);
  g.interact('lift');
  arriveAtRelay(g);
  wait(g, 2);
  expect(g.outcome).toBe('won');
  expect(g.hasCard).toBe(exit === 'door');
  expect(g.barrel).toBe(fixed.service);
  expect(g.seen).toBe(0);
  expect(g.alarm).toBe(false);
});
it('keeps the planned vault and avoids a door hint on an early tap on K-17', () => {
  const g = mission();
  g.pos = pt(5, 1);
  g.interact('computer');
  g.interact('rail');
  wait(g, 0.2);
  g.interact('case');
  expect(g.queued?.id).toBe('rail');
  expect(g.entryHintUntil).toBe(0);
  expect(g.msg).toContain('после прыжка');
});
it('does not send a quiet reader into the guard at the desk or leave a pending interaction', () => {
  const g = mission();
  g.pos = pt(5, 2);
  g.guard = pt(5, 1);
  g.heading = Math.PI;
  g.wait = 4;
  g.interact('computer');
  g.tick(1 / 60);
  expect(g.pos).toEqual(pt(5, 2));
  expect(g.queued).toBeUndefined();
  expect(g.route).toHaveLength(0);
  expect(g.msg).toContain('Охранник за компьютером');
  expect(g.detected).toBe(0);
  expect(g.readingDispatch).toBe(false);
});
it('reads the actual door lock, bypass and missing case without changing the report on a cancelled approach', () => {
  const g = mission();
  g.pos = pt(7, 1);
  g.interact('computer');
  g.stop();
  wait(g, 1.2);
  expect(g.audio).not.toContain('terminal');
  expect(g.diagnosticLeft).toBe(0);
  expect(g.readingDispatch).toBe(false);
  g.doorLocked = true;
  expect(g.dispatchReport).toContain('заблокирована');
  g.circuit = 'off';
  expect(g.dispatchReport).toContain('отключены');
  g.parcel = { kind: 'ren' };
  expect(g.dispatchReport).toContain('пуста');
});
it('armor absorbs one hit and leaves time for an escape', () => {
  const g = watchingLift([], true);
  g.pos = pt(4, 4);
  wait(g, 1.1);
  expect(g.armor).toBe(false);
  expect(g.outcome).toBe('');
  wait(g, 2);
  expect(g.outcome).toBe('lost');
});
it('allows planning several waypoints and no diagonal shortcuts', () => {
  const g = mission();
  g.go(pt(4, 7));
  g.go(pt(1, 6), true);
  expect(g.route).toContainEqual(pt(4, 7));
  expect(g.route.at(-1)).toEqual(pt(1, 6));
  g.route.forEach((p, i) => expect(dist(p, g.route[i - 1] ?? g.pos)).toBe(1));
  g.stop();
  expect(g.route).toHaveLength(0);
  expect(g.at('lift')).toEqual(fixed.lift);
});

it('checks for missing cargo in person and can be distracted on the way to the lift', () => {
  const g = mission();
  g.hidden = true;
  g.parcel = { kind: 'ren' };
  wait(g, 15);
  expect(g.missingReported).toBe(false);
  wait(g, 7.5);
  expect(g.mode).toBe('intercept');
  expect(g.target).toEqual(pt(6, 6));
  g.noise(pt(1, 6), 10);
  expect(g.mode).toBe('investigate');
  expect(g.target).toEqual(pt(1, 6));
});

it('retargets the breaker mid-step, finishes the current step, and switches power on arrival', () => {
  const g = mission();
  wait(g, 7.5);
  g.go(pt(4, 7));
  wait(g, 0.12);
  const first = g.route[0];
  const start = { ...g.pos };
  g.interact('light');
  expect(g.pos).toEqual(start);
  expect(g.route[0]).toEqual(first);
  expect(g.route.at(-1)).toEqual(pt(7, 1));
  expect(g.focus).toBe('light');
  expect(g.queued?.id).toBe('light');
  wait(g, 7);
  expect(g.pos).toEqual(pt(7, 1));
  expect(g.queued).toBeUndefined();
  expect(g.power).toBe(false);
  expect(g.mode).toBe('repair');
});
it('treats a repeated tap in transit as one command', () => {
  const g = mission();
  wait(g, 19);
  g.interact('light');
  const route = g.route.slice();
  wait(g, 0.1);
  g.interact('light');
  expect(g.route).toEqual(route);
  expect(g.power).toBe(true);
  expect(g.queued?.id).toBe('light');
  g.forecast();
  expect(g.power).toBe(true);
  wait(g, 5.6);
  expect(g.pos).toEqual(pt(7, 1));
  expect(g.power).toBe(false);
  expect(g.queued).toBeUndefined();
  expect(g.msg).toContain('Свет погашен');
});
it('preserves planned turns and drops the interaction on stop or a new command', () => {
  const g = mission();
  g.go(pt(4, 7), true);
  g.interact('light', true);
  expect(g.route).toContainEqual(pt(4, 7));
  const planned = g.route.slice();
  g.interact('light');
  expect(g.route).toEqual(planned);
  expect(g.queued?.id).toBe('light');
  g.stop();
  expect(g.queued).toBeUndefined();
  expect(g.route).toHaveLength(0);
  g.interact('light');
  g.go(pt(4, 7));
  expect(g.focus).toBeUndefined();
  expect(g.queued).toBeUndefined();
  g.interact('light');
  g.interact('radio');
  expect(g.focus).toBe('radio');
  expect(g.queued?.id).toBe('radio');
});
it('keeps walking if an inaccessible case is tapped, and does not cross a closed door', () => {
  const g = mission();
  g.go(pt(4, 7));
  const route = g.route.slice();
  g.interact('case');
  expect(g.route).toEqual(route);
  expect(g.msg).toContain('пропуск №09');
  expect(g.cargo).toBe(false);
});
it('explains a closed vault without committing the player to a route', () => {
  const g = mission();
  expect(g.caseBehindDoor).toBe(true);
  g.interact('case');
  expect(g.focus).toBe('case');
  expect(g.entryHintUntil).toBeGreaterThan(g.time);
  expect(g.queued).toBeUndefined();
  expect(g.route).toHaveLength(0);
  g.interact('door');
  expect(g.queued).toBeUndefined();
  expect(g.route).toHaveLength(0);
  g.hasCard = true;
  g.interact('door');
  expect(g.entryHintUntil).toBe(0);
  expect(g.queued?.id).toBe('door');
  g.stop();
  expect(g.go(pt(2, 1))).toBe(false);
  expect(g.entryHintUntil).toBeGreaterThan(g.time);
  expect(g.go(pt(3, 7))).toBe(true);
  expect(g.entryHintUntil).toBe(0);
});
it('does not insist on the door after a vault or a dropped case', () => {
  const g = mission();
  g.pos = pt(3, 1);
  expect(g.caseBehindDoor).toBe(false);
  g.pos = pt(4, 1);
  g.parcel = { kind: 'floor', p: pt(3, 1) };
  expect(g.caseBehindDoor).toBe(false);
  g.interact('case');
  expect(g.transit?.id).toBe('rail');
});
it('does not reverse the requested toggle if the radio timer already went off', () => {
  const g = mission();
  g.pos = pt(2, 6);
  g.radioAt = g.time + 0.2;
  g.interact('radio');
  wait(g, 0.6);
  expect(g.pos).toEqual(pt(1, 6));
  expect(g.radioAt).toBe(0);
  expect(g.queued).toBeUndefined();
});

it('waits for resume even when already next to an item', () => {
  const g = mission();
  g.pos = pt(1, 6);
  g.interact('radio', true);
  expect(g.radioAt).toBe(0);
  expect(g.queued?.id).toBe('radio');
  wait(g, 0.1);
  expect(g.radioAt).toBeGreaterThan(3);
  expect(g.queued).toBeUndefined();
});

it('pushes the cart on arrival and reaches a free side at the end of the rail', () => {
  const g = mission();
  g.pos = pt(5, 5);
  g.guard = pt(1, 2);
  g.wait = 10;
  g.interact('cart');
  wait(g, 2);
  expect(g.cart).toEqual(pt(4, 5));
  expect(g.cartMoved).toBe(true);
  g.interact('cart');
  wait(g, 2);
  expect(g.cart).toEqual(pt(5, 5));
  g.interact('cart');
  expect(g.queued).toBeUndefined();
  expect(g.cart).toEqual(pt(5, 5));
  expect(g.pos).not.toEqual(g.cart);
});

it('holds position while tracking a visible target and fires once', () => {
  const g = watchingLift();
  g.pos = pt(4, 5);
  wait(g, 0.65);
  expect(g.mode).toBe('aim');
  const guard = g.guard;
  g.go(pt(4, 4));
  wait(g, 0.55);
  expect(g.guard).toEqual(guard);
  expect(g.outcome).toBe('');
  wait(g, 0.25);
  expect(g.outcome).toBe('lost');
  expect(g.audio.filter((s) => s === 'shot')).toHaveLength(1);
  expect(g.fired?.to).toEqual(pt(4, 4));
});

it('breaks aim behind the cart and reports in place without tracking Ren', () => {
  const g = watchingLift();
  g.pos = pt(4, 6);
  g.heading = 0;
  wait(g, 0.65);
  expect(g.mode).toBe('aim');
  g.go(pt(2, 6));
  wait(g, 0.44);
  expect(g.mode).toBe('report');
  expect(g.shot).toBe(0);
  const target = g.target;
  expect(target).toEqual(g.guard);
  expect(g.noise(pt(1, 6), 10)).toBe(false);
  wait(g, 0.64);
  expect(g.pos).toEqual(pt(2, 6));
  expect(g.target).toEqual(target);
  expect(g.target).not.toEqual(g.pos);
  expect(g.fired).toBeUndefined();
});

it('pauses mid-stride to aim and resumes the grid path after losing sight', () => {
  const g = mission();
  wait(g, 3.6);
  g.pos = pt(2, 3);
  g.detected = 0.99;
  g.heading = -Math.PI / 2;
  wait(g, 0.05);
  expect(g.mode).toBe('aim');
  const guard = g.guard;
  expect(Number.isInteger(guard.x)).toBe(false);
  wait(g, 0.2);
  expect(g.guard).toEqual(guard);
  g.pos = pt(2, 2);
  wait(g, 1.3);
  expect(g.mode).toBe('report');
  expect(g.guard).toEqual(guard);
  expect(g.wait).toBeGreaterThan(0);
  wait(g, 3);
  expect(g.mode).toBe('patrol');
  expect(g.guard).toEqual(pt(2, 3));
  expect(g.seen).toBe(1);
});

it('exits on a backdrop tap and carries out an object tap directly from the locker', () => {
  const g = mission();
  g.pos = pt(1, 4);
  g.interact('locker');
  g.go(pt(-2, -2));
  expect(g.hidden).toBe(false);
  expect(g.route).toHaveLength(0);
  g.interact('locker');
  g.interact('radio');
  expect(g.hidden).toBe(false);
  wait(g, 1.2);
  expect(g.radioAt).toBeGreaterThan(g.time);
});

it('can cancel a planned locker exit on pause', () => {
  const g = mission();
  g.pos = pt(1, 4);
  g.interact('locker');
  g.go(pt(1, 6), true);
  expect(g.hidden).toBe(true);
  g.stop();
  wait(g, 0.2);
  expect(g.hidden).toBe(true);
  g.interact('radio', true);
  expect(g.hidden).toBe(true);
  wait(g, 1.2);
  expect(g.hidden).toBe(false);
  expect(g.radioAt).toBeGreaterThan(g.time);
});

it('ignores left swipes, pushes right from a distance and avoids standing in the way', () => {
  const g = mission();
  g.guard = pt(1, 2);
  g.wait = 10;
  g.pos = pt(4, 5);
  g.interact('cart', false, 1);
  expect(g.route.at(-1)).not.toEqual(pt(4, 5));
  wait(g, 1.2);
  expect(g.cart).toEqual(pt(4, 5));
  expect(g.pos).not.toEqual(g.cart);
  expect(g.mode).toBe('patrol');
  g.interact('cart', false, -1);
  expect(g.queued).toBeUndefined();
  expect(g.route).toHaveLength(0);
  wait(g, 1.3);
  expect(g.cart).toEqual(pt(4, 5));
});

it('marks only cover provided by the cart and attracts the guard to the new position', () => {
  const g = mission();
  g.heading = 0;
  g.pos = pt(3, 6);
  expect(g.coveredByCart(pt(2, 6))).toBe(true);
  expect(g.coveredByCart(pt(4, 6))).toBe(false);
  g.interact('cart', false, 1);
  expect(g.coveredByCart(pt(2, 6))).toBe(false);
  expect(g.coveredByCart(pt(4, 6))).toBe(true);
  expect(g.mode).toBe('investigate');
  expect(g.target).toEqual(pt(4, 5));
  expect(g.audio).toContain('cart');
  g.go(pt(1, 6));
  wait(g, 1.2);
  expect(g.mode).toBe('inspect');
  expect(g.busy).toBe(true);
  expect(g.guard).toEqual(pt(4, 4));
  wait(g, 4);
  expect(g.mode).toBe('patrol');
});

it('opens a clean escape window by diverting the guard to the right rail', () => {
  function attempt(push: boolean) {
    const g = mission();
    g.hasCard = g.cabinet.empty = true;
    const arrive = () => {
      for (let i = 0; i < 600 && g.route.length && !g.outcome; i++) g.tick(1 / 60);
    };
    wait(g, 21);
    service(g);
    wait(g, 10.4);
    if (push) g.interact('cart', false, 1);
    else g.go(pt(3, 6));
    arrive();
    wait(g, 1.5);
    walk(g, 1, 6);
    if (push) expect(g.mode).toBe('inspect');
    for (const id of ['door', 'case', 'exit', 'door', 'lift'] as const) {
      // Let the patrol pass the door before carrying the case out.
      wait(g, id === 'exit' ? 1.8 : 0.32);
      if (id === 'exit') g.go(pt(2, 3));
      else g.interact(id);
      arrive();
    }
    if (g.departing) wait(g, 1.5);
    return g;
  }
  const clean = attempt(true);
  expect(clean.seen).toBe(0);
  expect(clean.outcome).toBe('won');
  expect(attempt(false).outcome).toBe('lost');
});

it('distinguishes a close face-to-face crossing from passing before the guard turns', () => {
  function cross(start: number) {
    const g = mission();
    wait(g, start);
    g.pos = pt(4, 2);
    expect(g.go(pt(6, 2))).toBe(true);
    let peak = 0;
    for (let frame = 0; frame < 110; frame++) {
      g.tick(1 / 60);
      peak = Math.max(peak, g.detected);
    }
    return { g, peak };
  }
  // The guard turns north from (5, 4) and meets Ren in the aisle by the console.
  const close = cross(13.5);
  expect(close.g.seen).toBe(1);
  const early = cross(13);
  expect(early.peak).toBeGreaterThan(0);
  expect(early.g.seen).toBe(0);
  expect(early.g.pos).toEqual(pt(6, 2));
});

it('stops a quiet approach to the occupied square, but a path through the guard still makes contact', () => {
  const g = mission();
  wait(g, 17);
  expect(g.guard).toEqual(pt(5, 1));
  g.pos = pt(5, 3);
  walk(g, 5, 1);
  expect(g.pos).toEqual(pt(5, 2));
  expect(g.canSteal).toBe(true);
  g.guard = pt(5, 2);
  g.pos = pt(5, 4);
  expect(g.go(pt(5, 1))).toBe(true);
  wait(g, 0.68);
  expect(dist(g.guard, g.pos)).toBeCloseTo(0.68, 2);
  expect(g.sees(g.pos)).toBe(false);
  expect(g.detected).toBe(0);
  expect(g.mode).toBe('patrol');
  wait(g, 0.1);
  expect(g.outcome).toBe('lost');
  expect(g.fired).toBeUndefined();
  expect(g.reason).toContain('вплотную');
});

it('hears normal footsteps behind the guard without granting rear vision', () => {
  const g = mission();
  wait(g, 17);
  expect(g.guard).toEqual(pt(5, 1));
  g.quiet = false;
  g.pos = pt(5, 3);
  walk(g, 5, 2);
  expect(g.mode).toBe('investigate');
  expect(g.inSight).toBe(false);
  expect(g.target).toEqual(pt(5, 2));
});

it.each([true, false])(
  'recognizes a direct approach but keeps the cone edge unchanged with power=%s',
  (power) => {
    const g = mission();
    g.power = power;
    g.guard = pt(6, 2);
    g.heading = Math.PI / 2;
    g.assign('checkExit', pt(7, 2), 2);
    const normal = g.recognitionTime;
    const edge = g.spread * 0.9;
    g.pos = pt(6 + Math.cos(edge) * 0.9, 2 - Math.sin(edge) * 0.9);
    wait(g, 0.3);
    expect(g.inSight).toBe(true);
    expect(g.detected).toBeCloseTo(0.3 / normal);
    g.pos = pt(7, 2);
    wait(g, 0.17);
    expect(g.mode).toBe('aim');
  },
);

it('cannot grab Ren through a closed shutter even inside contact distance', () => {
  const door = mission();
  door.guard = pt(2, 2.75);
  door.heading = Math.PI;
  door.pos = pt(2, 2.25);
  door.tick(1 / 60);
  expect(door.inSight).toBe(false);
  expect(door.seen).toBe(0);
});

it('can cross the edge of the patrol cone without slowing the scene or triggering an alarm', () => {
  const g = mission();
  g.quiet = false;
  g.advanceFrame(3);
  g.go(pt(1, 6));
  let crossed = false;
  for (let frame = 0; frame < 130; frame++) {
    g.advanceFrame(1 / 60);
    if (g.danger && g.detected > 0) crossed = true;
  }
  expect(crossed).toBe(true);
  expect(g.time).toBeCloseTo(3 + 130 / 60);
  expect(g.pos).toEqual(pt(1, 6));
  expect(g.danger).toBe(false);
  expect(g.seen).toBe(0);
});

it('keeps the normal clock under fire and shoots an exposed runner', () => {
  const g = watchingLift();
  g.quiet = false;
  g.go(pt(2, 3));
  g.advanceFrame(0.6);
  expect(g.mode).toBe('aim');
  const { time, shot } = g;
  g.advanceFrame(0.2);
  expect(g.time - time).toBeCloseTo(0.2);
  expect(shot - g.shot).toBeCloseTo(0.2);
  g.advanceFrame(0.6);
  expect(g.outcome).toBe('lost');
  expect(g.seen).toBe(1);
});

it('spends Last Chance only at full recognition, keeps the route and loses the next lock normally', () => {
  const g = watchingLift(['chance']);
  g.quiet = false;
  g.interact('light');
  g.advanceFrame(0.31);
  expect(g.detected).toBeGreaterThan(0);
  expect(g.chanceReady).toBe(true);
  expect(g.activate('chance')).toBe(false);
  g.advanceFrame(0.29);
  expect(g.queued?.id).toBe('light');
  expect(g.chanceReady).toBe(false);
  expect(g.cloakLeft).toBeGreaterThan(0);
  expect(g.mode).toBe('investigate');
  expect(g.seen).toBe(0);
  expect(g.audio).not.toContain('alarm');
  expect(g.used.has('Последний шанс')).toBe(true);
  expect(g.danger).toBe(false);
  const target = g.target;
  const left = g.cloakLeft;
  g.go(pt(6, 7));
  g.advanceFrame(left - 0.01);
  expect(g.target).toEqual(target);
  expect(g.danger).toBe(false);
  expect(g.cloakLeft).toBeCloseTo(0.01);
  // Return to the open aisle within clear sight of the guard.
  g.stop();
  g.pos = pt(6, 6);
  g.guard = pt(6, 4);
  g.heading = 0;
  g.assign('investigate', g.pos, 3);
  g.advanceFrame(0.42);
  expect(g.mode).toBe('aim');
  expect(g.seen).toBe(1);
  expect(g.cloakLeft).toBe(0);
  g.advanceFrame(0.8);
  expect(g.outcome).toBe('lost');
  expect(mission(g.loadout).chanceReady).toBe(true);
});
it('keeps armor for a real shot and preserves noise while cloaked', () => {
  const g = watchingLift(['chance'], true);
  g.pos = pt(6, 6);
  g.detected = 0.999;
  g.advanceFrame(1 / 60);
  expect(g.cloakLeft / 0.75).toBeCloseTo(1.2);
  expect(g.armor).toBe(true);
  expect(g.noise(pt(5, 4), 5)).toBe(true);
  expect(g.target).toEqual(pt(5, 4));
  g.guard = pt(6, 4);
  g.heading = 0;
  g.assign('investigate', g.pos, 4);
  g.advanceFrame(2.4);
  expect(g.armor).toBe(false);
  expect(g.outcome).toBe('');
  expect(g.chanceReady).toBe(false);
});
it('cancels the queued action when the player taps back toward cover under fire', () => {
  const g = watchingLift();
  g.quiet = false;
  g.interact('light');
  g.advanceFrame(0.31);
  expect(g.danger).toBe(true);
  expect(g.seen).toBe(0);
  g.advanceFrame(0.29);
  expect(g.mode).toBe('aim');
  expect(g.queued?.id).toBe('light');
  const before = g.pos;
  expect(g.go(pt(6, 7))).toBe(true);
  expect(g.pos).toEqual(before);
  expect(g.queued).toBeUndefined();
  expect(g.focus).toBeUndefined();
  g.advanceFrame(2);
  expect(g.pos.y).toBeGreaterThan(before.y);
  expect(g.pos).toEqual(pt(6, 7));

  expect(g.seen).toBe(1);
  expect(g.mode).toBe('report');
  expect(g.power).toBe(true);
});

it('turns back on an ordinary floor tap without completing the dangerous step', () => {
  const g = watchingLift();
  g.go(pt(2, 3));
  wait(g, 0.42);
  const y = g.pos.y;
  expect(g.danger).toBe(true);
  g.go(pt(6, 7));
  wait(g, 0.05);
  expect(g.pos.y).toBeGreaterThan(y);
  expect(g.route).toEqual([pt(6, 7)]);
});

function railRun(start: number) {
  const g = mission();
  service(g);
  expect(g.doorLocked).toBe(true);
  wait(g, start);
  const tap = (id: Item) => {
    g.interact(id);
    for (let i = 0; i < 600 && g.route.length && !g.outcome; i++) g.tick(1 / 60);
    wait(g, 0.3);
  };
  tap('tunnel');
  expect(g.pos).toEqual(pt(7, 2));
  tap('rail');
  expect(g.pos).toEqual(pt(3, 1));
  tap('case');
  expect(g.cargo).toBe(true);
  tap('rail');
  expect(g.pos).toEqual(pt(4, 1));
  expect(g.used.has('Бросок К-17')).toBe(true);
  expect(g.cargo).toBe(true);
  tap('tunnel');
  if (!g.outcome) {
    expect(g.pos).toEqual(pt(7, 4));
    tap('lift');
    if (g.departing) wait(g, 1.5);
  }
  return g;
}
it('makes the loaded return risky but still allows a timed round trip with the shutter closed', () => {
  // Account for the round trip past the bend before meeting the patrol.
  expect(railRun(3 - extraCableTime).outcome).toBe('lost');
  const g = railRun(18.5 - extraCableTime);
  expect(g.outcome).toBe('won');
  expect(g.seen).toBe(0);
  expect(g.open).toBe(false);
});
it('leaves one case on the floor, out of reach across a closed shutter or railing', () => {
  const g = mission(['magnet']);
  g.pos = pt(1, -1);
  expect(g.use('case')).toBe(true);
  g.pos = pt(2, 2);
  expect(g.dropCase()).toBe(true);
  expect(g.dropCase()).toBe(false);
  g.pos = pt(2, 3);
  expect(g.at('case')).toEqual(pt(2, 2));
  expect(g.use('case')).toBe(false);
  expect(g.use('case', true)).toBe(false);
  g.open = true;
  expect(g.use('case')).toBe(true);
  g.pos = pt(3, 1);
  g.dropCase();
  g.pos = pt(4, 1);
  expect(g.use('case')).toBe(false);
  expect(g.use('case', true)).toBe(true);
  expect(g.canPickUp).toBe(false);
});
it('lets Ren stop after throwing and leaves a retrievable case after the impact', () => {
  const g = mission(['magnet']);
  g.pos = pt(3, 1);
  g.parcel = { kind: 'ren' };
  g.interact('rail');
  wait(g, 0.42);
  expect(g.parcel.kind).toBe('flight');
  expect(g.pulse).toBeUndefined();
  expect(g.canPickUp).toBe(false);
  expect(g.beforeVault).toBe(true);
  g.stop();
  wait(g, 0.42);
  expect(g.pos).toEqual(pt(3, 1));
  expect(g.pulse).toMatchObject({ p: pt(4, 1), r: 5 });
  expect(g.parcel).toEqual({ kind: 'floor', p: pt(4, 1) });
  expect(g.use('case', true)).toBe(true);
  wait(g, 0.9);
  expect(g.pos).toEqual(pt(3, 1));
  expect(g.cargo).toBe(true);
});
it('resumes a stopped throw on a case tap, picking it up only after landing', () => {
  const g = mission();
  g.pos = pt(3, 1);
  g.parcel = { kind: 'ren' };
  g.guard = pt(1, 7);
  g.wait = 10;
  g.interact('rail');
  wait(g, 1);
  g.stop();
  expect(g.caseAcrossRail).toBe(true);
  g.interact('case');
  wait(g, 0.5);
  expect(g.cargo).toBe(false);
  wait(g, 0.4);
  expect(g.pos).toEqual(pt(4, 1));
  expect(g.cargo).toBe(true);
});
it('keeps both ends open but forces walkers and sight lines around the loaded rack', () => {
  const g = mission();
  const near = pt(7, 4),
    far = pt(7, 2);
  expect(fixed.tunnel).toEqual(pt(7, 3));
  expect(clear(g, near) && clear(g, far)).toBe(true);
  for (const x of [6, 7]) {
    expect(clear(g, pt(x, 3))).toBe(false);
    for (const quiet of [false, true]) {
      g.quiet = quiet;
      expect(ray(g, pt(x, 2), pt(x, 4), undefined, true)).toBe(false);
    }
  }
  g.pos = near;
  expect(g.go(far)).toBe(true);
  expect(g.route).toHaveLength(6);
  expect(g.route).toContainEqual(pt(5, 3));
  expect(g.queued).toBeUndefined();
  expect(g.transit).toBeUndefined();
});
it.each([2, 4])('chooses the nearer end at y=%i and can reverse towards a floor or fixture', (y) => {
  for (const target of ['floor', 'light', 'tunnel'] as const) {
    const g = mission();
    g.guard = pt(1, 2);
    g.wait = 10;
    g.pos = pt(7, y === 2 ? 1 : 5);
    g.interact('tunnel');
    expect(g.route).toEqual([pt(7, y)]);
    wait(g, 0.65);
    g.holdTunnel();
    wait(g, 1);
    expect(g.waitingInside).toBe(true);
    if (target === 'floor') g.go(pt(7, 5));
    else g.interact(target);
    expect(g.waitingInside).toBe(false);
    expect(g.route[0]).toEqual(pt(7, target === 'floor' ? 4 : target === 'light' ? 2 : 6 - y));
  }
});
it.each([false, true])('only alerts a nearby guard to scraping metal with cargo=%s', (loaded) => {
  const g = mission();
  g.pos = pt(7, 2);
  g.guard = pt(5, 4);
  g.wait = 10;
  if (loaded) g.parcel = { kind: 'ren' };
  g.interact('tunnel');
  wait(g, 0.65);
  expect(g.cargo).toBe(loaded);
  expect(g.audio.includes('scrape')).toBe(loaded);
  if (loaded) {
    expect(g.mode).toBe('investigate');
    expect(g.target).toEqual(fixed.tunnel);
    expect(g.crossingProgress).toBeLessThan(0.25);
  } else {
    expect(g.mode).toBe('patrol');
    expect(g.pulse).toBeUndefined();
    expect(g.crossingProgress).toBeGreaterThan(0.4);
  }
});
it.each([0, 1.25])('cuts off a witnessed rush to the breaker after a %s delay', (delay) => {
  const g = mission();
  g.quiet = false;
  wait(g, delay);
  g.interact('tunnel');
  wait(g, 1.6);
  // One run breaks sight at yellow, the other breaks an existing lock.
  const before = delay === 0 ? 0 : 1;
  expect(g.seen).toBe(before);
  expect(g.mode).toBe('checkExit');
  expect(g.target).toEqual(pt(7, 2));
  expect(g.shot).toBe(0);
  expect(g.transit?.id).toBe('tunnel');
  g.interact('light');
  wait(g, 0.7);
  expect(g.guard).toEqual(pt(6, 2));
  expect(g.sees(pt(7, 2))).toBe(true);
  expect(g.inSight).toBe(false);
  expect(g.seen).toBe(before);
  wait(g, 2);
  expect(g.seen).toBe(before + 1);
  expect(g.outcome).toBe('lost');
});
it.each([true, false])('allows a feint or waiting out the exit check (reverse=%s)', (reverse) => {
  const g = mission();
  g.quiet = false;
  g.interact('tunnel');
  wait(g, 1.5);
  g.holdTunnel();
  wait(g, 1);
  expect(g.waitingInside).toBe(true);
  expect(g.mode).toBe('checkExit');
  if (!reverse) {
    wait(g, 4);
    expect(g.mode).toBe('patrol');
    expect(g.sees(pt(7, 2))).toBe(false);
  }
  expect(g.leaveTunnel(reverse)).toBe(true);
  wait(g, 1.4);
  expect(g.pos).toEqual(pt(7, reverse ? 4 : 2));
  if (reverse) expect(g.target).toEqual(pt(7, 2));
  expect(g.seen).toBe(0);
  expect(g.outcome).toBe('');
});
it('checks the lift side when entry from the breaker was visible', () => {
  const g = mission();
  g.pos = pt(7, 2);
  g.guard = pt(5, 2);
  g.heading = Math.PI / 2;
  g.assign('search', g.guard, 5);
  g.interact('tunnel');
  g.holdTunnel();
  wait(g, 2);
  expect(g.waitingInside).toBe(true);
  expect(g.mode).toBe('checkExit');
  expect(g.guard).toEqual(pt(6, 4));
  expect(g.sees(pt(7, 4))).toBe(true);
  expect(g.inSight).toBe(false);
  expect(g.noise(pt(3, 5), 4)).toBe(true);
  expect(g.mode).toBe('investigate');
});
it('still rewards a quiet approach while the patrol turns away', () => {
  const g = mission();
  wait(g, 3);
  g.interact('tunnel');
  wait(g, 2.4);
  expect(g.transit?.id).toBe('tunnel');
  expect(g.mode).toBe('patrol');
  g.interact('light');
  wait(g, 2);
  expect(g.power).toBe(false);
  expect(g.seen).toBe(0);
  expect(g.outcome).toBe('');
});
it('can hide under the rack in real time, then turn around with the noisy load', () => {
  const g = mission();
  g.pos = pt(7, 4);
  g.parcel = { kind: 'ren' };
  g.interact('tunnel');
  wait(g, 0.3);
  g.holdTunnel();
  wait(g, 1.5);
  expect(g.waitingInside).toBe(true);
  expect(g.pulse).toMatchObject({ p: fixed.tunnel, r: 2.8 });
  const progress = g.crossingProgress,
    guard = g.guard;
  wait(g, 5);
  expect(g.crossingProgress).toBe(progress);
  expect(g.guard).not.toEqual(guard);
  expect(g.seen).toBe(0);
  expect(g.dropCase()).toBe(false);
  expect(g.leaveTunnel(true)).toBe(true);
  wait(g, 1.7);
  expect(g.pos).toEqual(pt(7, 4));
  expect(g.cargo).toBe(true);
  expect(g.pulse?.p).toEqual(g.pos);
});
it('stays under the rack if the far end is occupied', () => {
  const g = mission();
  g.pos = pt(7, 4);
  g.guard = pt(7, 2);
  g.wait = 10;
  g.interact('tunnel');
  wait(g, 2);
  expect(g.waitingInside).toBe(true);
  expect(g.leaveTunnel()).toBe(false);
  expect(g.leaveTunnel(true)).toBe(true);
  wait(g, 1.6);
  expect(g.pos).toEqual(pt(7, 4));
});
it('discovers a stolen 09 only at the next closed-door check and starts one lockdown', () => {
  const g = stealAtDoor();
  // Stay out of sight while the guard finishes this visit and goes around.
  g.pos = pt(6, 7);
  g.hidden = true;
  wait(g, .7);
  expect(g.guard).toEqual(pt(2, 3));
  expect(g.alarm).toBe(false);
  wait(g, 3);
  expect(g.guard).not.toEqual(pt(2, 3));
  expect(g.alarm).toBe(false);
  g.forecast();
  expect(g.alarm).toBe(false);
  for (let i = 0; i < 60 * 60 && !g.alarm; i++) g.tick(1 / 60);
  expect(g.guard).toEqual(pt(2, 3));
  expect(g.open).toBe(false);
  expect(g.passAlarm).toBe(true);
  expect(g.alarm).toBe(true);
  expect(g.reportingMissingPass).toBe(true);
  expect(g.mode).toBe('respond');
  expect(g.lockdownLeft).toBeCloseTo(8 * pace);
  expect(g.audio.filter(sound => sound === 'siren')).toHaveLength(1);
  wait(g, 2.1 * pace);
  expect(g.reportingMissingPass).toBe(false);
  expect(g.lockdownLeft).toBeCloseTo(5.9 * pace, 1);
  wait(g, 6 * pace);
  expect(g.outcome).toBe('lost');
});

it('checks the closed reader with the original pass when Ren has the spare', () => {
  const g = mission();
  g.hasCard = g.cabinet.empty = true;
  for (let i = 0; i < 600 && !g.open; i++) g.tick(1 / 60);
  expect(g.cardCheck).toBe(1);
  expect(g.open).toBe(true);
  expect(g.sensorsArmed).toBe(false);
  wait(g, 2);
  expect(g.open).toBe(false);
  expect(g.alarm).toBe(false);
  expect(g.sensorsArmed).toBe(true);
});

it.each([true, false])('walks into an open vault without checking a badge or sealing the door, spare=%s', spare => {
  const g = mission();
  g.hasCard = true;
  g.cabinet.empty = spare;
  g.pos = pt(2, 3);
  expect(g.use('door')).toBe(true);
  g.pos = pt(6, 7);
  expect(g.sensorsArmed).toBe(false);
  wait(g, 2);
  expect(g.mode).toBe('patrol');
  wait(g, 3.4);
  expect(g.mode).toBe('checkDoor');
  expect(g.guard).toEqual(pt(2, 1));
  expect(g.open).toBe(true);
  for (let n = 0; n < 8 * 60; n++) {
    g.tick(1 / 60);
    expect(g.mode).not.toBe('seal');
    expect(g.open).toBe(true);
    expect(g.alarm).toBe(false);
  }
  expect(g.mode).toBe('patrol');
  expect(g.sensorsArmed).toBe(false);
});
it('physically returns visible cargo, unlocks the vault and seals it behind the guard', () => {
  const g = watchingLift(['magnet']);
  g.parcel = { kind: 'floor', p: pt(5, 5) };
  wait(g, 1.6);
  expect(g.mode).toBe('recover');
  expect(g.guard).toEqual(pt(5, 5));
  expect(g.canPickUp).toBe(true);
  g.forecast();
  expect(g.open).toBe(false);
  expect(g.parcel.kind).toBe('floor');
  wait(g, 1.2);
  expect(g.parcel.kind).toBe('guard');
  expect(g.at('case')).toEqual(g.guard);
  expect(g.use('case', true)).toBe(false);
  wait(g, 4);
  expect(g.open).toBe(true);
  expect(g.mode).toBe('returnCase');
  wait(g, 4);
  expect(g.mode).toBe('seal');
  expect(g.at('case')).toEqual(fixed.case);
  wait(g, 3.5);
  expect(g.open).toBe(false);
  expect(g.at('case')).toEqual(fixed.case);
  expect(g.mode).toBe('patrol');
});
it('does not track a hidden case or take it after a faster magnetic pickup', () => {
  const g = watchingLift(['magnet']);
  g.parcel = { kind: 'floor', p: pt(2, 2) };
  wait(g, 1);
  expect(g.mode).toBe('patrol');
  g.parcel = { kind: 'floor', p: pt(6, 6) };
  wait(g, 0.2);
  expect(g.mode).toBe('recover');
  expect(g.use('case', true)).toBe(true);
  wait(g, 4);
  expect(g.cargo).toBe(true);
  expect(g.mode).not.toBe('returnCase');
});
it('keeps the rack solid for walking, commits a crawl and accepts a follow-up order', () => {
  const g = mission(['blink']);
  g.pos = pt(7, 4);
  g.guard = pt(1, 2);
  g.wait = 10;
  expect(path(g, g.pos, pt(7, 2))?.length).toBeGreaterThan(2);
  g.interact('tunnel');
  wait(g, 0.76);
  expect(g.pos.y).toBeCloseTo(3, 0);
  expect(g.activate('blink')).toBe(false);
  g.stop();
  expect(g.route).toEqual([pt(7, 2)]);
  g.interact('light');
  expect(g.route[0]).toEqual(pt(7, 2));
  wait(g, 2.1);
  expect(g.transit).toBeUndefined();
  expect(g.pos).toEqual(pt(7, 1));
  expect(g.power).toBe(false);
});
it('checks the landing and makes noise only after clearing the rail', () => {
  const g = mission();
  g.pos = pt(4, 1);
  g.guard = pt(3, 1);
  expect(g.use('rail')).toBe(false);
  g.guard = pt(5, 1);
  g.wait = 5;
  g.quiet = false;
  g.interact('rail');
  wait(g, 0.4);
  expect(g.pulse).toBeUndefined();
  wait(g, 0.5);
  expect(g.pulse?.p).toEqual(pt(3, 1));
  expect(g.mode).toBe('investigate');
  expect(g.next).toEqual(pt(4, 1));
});
it('keeps one throwable per mission, attracting the guard at impact and never through a wall', () => {
  const g = mission();
  expect(g.throwBolt(pt(4, 5))).toBe(false);
  expect(g.throwBolt(pt(6, 4))).toBe(true);
  wait(g, 0.4);
  expect(g.mode).toBe('patrol');
  expect(g.pulse).toBeUndefined();
  wait(g, 0.3);
  expect(g.mode).toBe('investigate');
  expect(g.target).toEqual(pt(6, 4));
  expect(g.throwBolt(pt(6, 5))).toBe(false);
  expect(g.audio.filter((s) => s === 'coin')).toHaveLength(1);
  const outside = mission();
  outside.pos = pt(2, 3);
  expect(outside.throwBolt(pt(2, 2))).toBe(false);
});

it('keeps the first order on the moving deck and starts the clock at docking', () => {
  const g = new Game(['blink'], false);
  expect(g.platformHeight).toBeCloseTo(-liftDrop);
  g.boardLift();
  g.interact('radio');
  g.advanceFrame(0.85 * pace);
  expect(g.pos).toEqual(pt(6, 7));
  expect(g.time).toBe(0);
  expect(g.canThrow).toBe(false);
  expect(g.platformHeight).toBeGreaterThan(-2);
  expect(g.platformHeight).toBeLessThan(-0.5);
  expect(g.queued?.id).toBe('radio');
  g.advanceFrame(0.94 * pace);
  expect(g.platformHeight).toBe(0);
  expect(g.audio.filter((a) => a === 'impact')).toHaveLength(1);
  expect(g.time).toBeGreaterThan(0);
  expect(g.time).toBeLessThan(0.1);
  expect(g.pos.x).toBeLessThan(6);
});
it('keeps the vault behind the shutter and the shaft connected only at its landing', () => {
  const g = mission();
  expect(clear(g, pt(8, 5))).toBe(false);
  expect(clear(g, pt(-1, 1))).toBe(false);
  expect(path(g, pt(8, 8), pt(-1, -2))).toBeUndefined();
  g.open = true;
  const route = path(g, pt(8, 8), pt(-1, -2))!;
  expect(route).toContainEqual(pt(2, 2));
  expect(route.at(-1)).toEqual(pt(-1, -2));
  expect(ray(g, pt(4, 1), pt(3, -2))).toBe(false);
  expect(ray(g, pt(4, 1), fixed.case, fixed.case)).toBe(true);
});

it('descends with the case, locks orders and counts the win only at the lower stop', () => {
  const g = mission(['blink', 'optic']);
  g.parcel = { kind: 'ren' };
  const start = g.pos;
  const time = g.time;
  expect(g.use('lift')).toBe(true);
  expect(g.departing).toBe(true);
  expect(g.outcome).toBe('');
  g.advanceFrame(0.9 * pace);
  expect(g.platformHeight).toBeLessThan(-1);
  expect(g.platformHeight).toBeGreaterThan(-3);
  expect(g.outcome).toBe('');
  expect(g.dropCase()).toBe(false);
  expect(g.canThrow).toBe(false);
  expect(g.go(pt(6, 5))).toBe(false);
  expect(g.activate('optic')).toBe(false);
  expect(g.blink(pt(7, 7))).toBe(false);
  g.interact('radio');
  expect(g.route).toHaveLength(0);
  expect(g.use('lift')).toBe(false);
  g.advanceFrame(0.9 * pace);
  expect(g.platformHeight).toBeCloseTo(-liftDrop);
  expect(g.outcome).toBe('');
  g.advanceFrame(0.24 * pace);
  expect(g.outcome).toBe('won');
  expect(g.pos).toEqual(start);
  expect(g.time).toBe(time);
  expect(g.cargo).toBe(true);
  expect(g.audio.filter((s) => s === 'impact')).toHaveLength(1);
});

it('trips before pickup, even in the dark, and sends the guard through the locked shutter', () => {
  const g = mission();
  g.power = false;
  g.pos = pt(2, 0);
  g.interact('case');
  wait(g, 0.5);
  expect(g.alarm).toBe(true);
  expect(g.cargo).toBe(false);
  expect(g.audio).toContain('siren');
  expect(g.mode).toBe('respond');
  expect(g.noise(pt(4, 3), 10)).toBe(false);
  const initial = g.guard;
  wait(g, 0.45);
  expect(dist(initial, g.guard)).toBeGreaterThan(1.35);
  expect(dist(g.guard, fixed.door)).toBeLessThan(dist(initial, fixed.door));
  wait(g, 1.1);
  expect(g.open).toBe(true);
  expect(g.canService).toBe(false);
  wait(g, 4);
  expect(g.outcome).toBe('lost');
  expect(g.time).toBeLessThan(8 * pace);
});

it('detects a blink inside the perimeter and prevents extraction even after contact breaks', () => {
  const g = mission(['blink', 'chance']);
  g.pos = pt(2, 1);
  expect(g.blink(pt(1, 0))).toBe(true);
  expect(g.alarm).toBe(true);
  g.pos = pt(6, 7);
  g.parcel = { kind: 'ren' };
  expect(g.use('lift')).toBe(false);
  expect(g.departing).toBe(false);
  wait(g, 9 * pace);
  expect(g.outcome).toBe('lost');
});

it('hides the relay room until crossing, isolates both floors and requires cutting the cable', () => {
  const g = mission(mods);
  expect(g.inRelay).toBe(false);
  expect(clear(g, fixed.service)).toBe(false);
  g.interact('service');
  expect(g.route).toHaveLength(0);
  expect(g.canService).toBe(false);
  moveBarrel(g);
  expect(clear(g, fixed.service)).toBe(true);
  expect(clear(g, pt(1, 7))).toBe(false);
  expect(clear(g, pt(-2, -2))).toBe(false);
  expect(g.use('service', true)).toBe(false);
  g.interact('service');
  wait(g, 0.82);
  expect(g.transit?.id).toBe('service');
  expect(g.inRelay).toBe(false);
  expect(g.go(pt(4, 4))).toBe(false);
  arriveAtRelay(g);
  expect(g.inRelay).toBe(true);
  const guard = g.guard,
    trail = g.trail.slice();
  expect(g.go(pt(6, 5))).toBe(false);
  expect(g.canThrow).toBe(false);
  expect(g.activate('blink')).toBe(false);
  expect(g.use('light')).toBe(false);
  g.interact('door');
  expect(g.queued).toBeUndefined();
  g.operateRelay('wires');
  wait(g, 0.3);
  g.stop();
  arriveAtRelay(g);
  expect(g.security).toBe('armed');
  walk(g, relay.wires.x, relay.wires.y);
  wait(g, 3);
  expect(g.security).toBe('armed');
  expect(g.guard).not.toEqual(guard);
  expect(g.seen).toBe(0);
  expect(g.trail).toEqual(trail);
  g.diagnosticLeft = 4 * pace;
  g.operateRelay('wires');
  wait(g, 1);
  expect(g.diagnosticLeft).toBe(0);
  expect(g.security).toBe('off');
  expect(g.inRelay).toBe(true);
  g.operateRelay('exit');
  arriveAtRelay(g);
  expect(g.inRelay).toBe(false);
  expect(g.pos).toEqual(fixed.service);
  expect(g.canService).toBe(false);
});
it('can discover B1 at the receiving stack, cross the real span and dislodge the drum from below', () => {
  const g = new Game();
  g.startBayPractice();
  g.quiet = true;
  wait(g, 4);
  walk(g, -1, 1);
  expect(g.ductKnown).toBe(false);
  walk(g, duct.bay.x, duct.bay.y);
  expect(g.ductKnown).toBe(true);
  expect(g.inRelay).toBe(false);
  g.operateRelay('duct');
  arriveAtRelay(g);
  expect(g.inRelay).toBe(true);
  expect(g.pos).toEqual(pt(duct.bay.x + receivingOrigin.x, duct.bay.y + receivingOrigin.y));
  expect(dist(g.pos, fixed.service)).toBe(13);
  expect(ventilation.route(g.pos, fixed.service)).toHaveLength(23);
  expect(ventilation.open(pt(2, 1))).toBe(false);
  expect(g.go(fixed.service)).toBe(true);
  expect(g.route).toHaveLength(23);
  wait(g, 1.6);
  g.stop();
  arriveAtRelay(g);
  const mid = g.pos;
  wait(g, .7);
  expect(g.pos).toEqual(mid);
  expect(g.pos.y).toBeGreaterThan(relay.duct.y);
  expect(g.pos.y).toBeLessThan(relay.wires.y);
  const previous = ventilation.route(mid, relay.duct)![0];
  walk(g, previous.x, previous.y);
  expect(g.pos).toEqual(previous);
  walk(g, relay.exit.x, relay.exit.y);
  expect(g.circuit).toBe('armed');
  expect(g.hatchOpen).toBe(false);
  g.operateRelay('exit');
  arriveAtRelay(g);
  expect(g.barrel).toEqual(pt(1,7));
  expect(g.inRelay).toBe(true);
  expect(g.audio).toContain('scrape');
  g.operateRelay('exit');
  arriveAtRelay(g);
  expect(g.pos).toEqual(fixed.service);
  expect(g.inRelay || g.inReceiving).toBe(false);
  expect(g.circuit).toBe('armed');
});

it('explores B1 side branches independently of the laser cable and primes only the next bay exit', () => {
  const g = new Game();
  g.started = g.inRelay = true;
  g.pos = relay.exit;
  const useStation = (action: 'tools'|'monitor'|'valve'|'duct') => {
    g.operateRelay(action);
    arriveAtRelay(g);
  };
  useStation('tools');
  expect(g.pos).toEqual(relay.tools);
  expect(g.boltsLeft).toBe(2);
  useStation('tools');
  expect(g.boltsLeft).toBe(2);
  useStation('monitor');
  expect(g.pos).toEqual(relay.monitor);
  expect(g.monitorOn).toBe(true);
  useStation('valve');
  expect(g.pos).toEqual(relay.valve);
  expect(g.steamPrimed).toBe(true);
  wait(g, 9);
  expect(g.steamLeft).toBe(0);
  useStation('duct');
  expect(g.inReceiving).toBe(true);
  expect(g.steamLeft).toBeCloseTo(8);
  expect(g.steamPrimed).toBe(false);
  expect(g.circuit).toBe('armed');
  expect(g.hasTen).toBe(false);
});

function returnWithSpareViaDuct() {
  const g = new Game();
  g.started = g.quiet = true;
  maskScrape(g);
  moveBarrel(g);
  g.interact('service');
  arriveAtRelay(g);
  expect(g.inRelay).toBe(true);
  wait(g, 2);
  g.operateRelay('duct');
  arriveAtRelay(g);
  expect(g.inReceiving).toBe(true);
  expect(g.inRelay).toBe(false);
  expect(g.pos).toEqual(duct.bay);
  expect(g.ductKnown).toBe(true);
  expect(g.canEnterReceiving).toBe(false);
  expect(g.hasCard).toBe(false);
  expect(g.circuit).toBe('armed');

  // The attendant has turned away by the time Ren has traversed B1.
  g.collectSpare();
  for (let n = 0; g.cabinet.collecting && n < 300; n++) g.tick(1 / 60);
  expect(g.hasCard).toBe(true);
  expect(g.cabinet.empty).toBe(true);
  expect(g.guardHasCard).toBe(true);
  g.operateRelay('duct');
  arriveAtRelay(g);
  expect(g.inRelay).toBe(true);
  expect(g.inReceiving).toBe(false);
  expect(g.pos).toEqual(relay.duct);
  return g;
}

it('reaches the spare 09 and the vault unseen through B1 without stealing either pass', () => {
  const g = returnWithSpareViaDuct();
  g.operateRelay('exit');
  arriveAtRelay(g);
  expect(g.pos).toEqual(fixed.service);
  expect(g.security).toBe('armed');
  g.interact('door');
  arriveAtRelay(g);
  expect(g.open).toBe(true);
  expect(g.security).toBe('off');
  expect(g.circuit).toBe('armed');
  expect(g.hasTen).toBe(false);
  expect(g.watch!.passStolen).toBe(false);
  expect(g.alarm).toBe(false);
  expect(g.outcome).toBeFalsy();
  expect(g.seen).toBe(0);
});

it('can extract K-17 cleanly after waiting out a patrol cycle below the warehouse', () => {
  const g = returnWithSpareViaDuct();
  // Surface as the patrol finishes its check at 09 and turns toward the lift.
  wait(g, 6.5);
  g.operateRelay('exit');
  arriveAtRelay(g);
  g.interact('door');
  arriveAtRelay(g);
  wait(g, .3);
  g.interact('case');
  arriveAtRelay(g);
  expect(g.cargo).toBe(true);
  wait(g, .25);
  g.interact('lift');
  arriveAtRelay(g);
  wait(g, 2);
  expect(g.outcome).toBe('won');
  expect(g.seen).toBe(0);
  expect(g.alarm).toBe(false);
});

it('allows cancelling the approach, then commits to a single climb after cutting the wires', () => {
  const g = new Game();
  g.started = g.quiet = true;
  maskScrape(g);
  moveBarrel(g);
  g.interact('service');
  arriveAtRelay(g);
  g.operateRelay('duct');
  wait(g, .1);
  g.stop();
  arriveAtRelay(g);
  expect(g.inRelay).toBe(true);
  expect(g.relayOrder).toBeUndefined();
  g.operateRelay('wires');
  arriveAtRelay(g);
  expect(g.circuit).toBe('off');
  g.operateRelay('duct');
  for (let i = 0; i < 900 && !g.changingFloor; i++) g.tick(1/60);
  expect(g.transit?.id).toBe('duct');
  g.stop();
  expect(g.go(fixed.service)).toBe(false);
  g.operateRelay('exit');
  arriveAtRelay(g);
  expect(g.pos).toEqual(duct.bay);
  expect(g.circuit).toBe('off');
  expect(g.canService).toBe(true);
});

it('can leave the hidden room without disarming the sensors and go back in', () => {
  const g = mission();
  moveBarrel(g);
  g.interact('service');
  arriveAtRelay(g);
  // Wait in the recess without operating the switch.
  walk(g, relay.wires.x, relay.wires.y);
  expect(g.sees(fixed.service)).toBe(true);
  wait(g, 6);
  g.operateRelay('exit');
  arriveAtRelay(g);
  expect(g.inRelay).toBe(false);
  expect(g.security).toBe('armed');
  expect(g.pos).toEqual(fixed.service);
  g.interact('service');
  arriveAtRelay(g);
  expect(g.inRelay).toBe(true);
  expect(g.security).toBe('armed');
});

it('only breaks the guard line behind waist-high cargo when crouched', () => {
  const g = mission();
  for (const [guard, pos] of [
    [pt(3, 4), pt(3, 6)],
    [pt(1, -1), pt(3, -1)],
    [pt(3, 7), pt(1, 7)],
  ]) {
    g.guard = guard;
    g.pos = pos;
    g.heading = Math.atan2(pos.x - guard.x, pos.y - guard.y);
    g.quiet = false;
    expect(g.sees(pos)).toBe(true);
    expect(ray(g, guard, pos)).toBe(false);
    g.quiet = true;
    expect(g.sees(pos)).toBe(false);
  }
  g.guard = pt(5, 5);
  g.heading = 0;
  g.quiet = false;
  expect(g.sees(pt(5, 7))).toBe(false);
});
it('crouching in place behind the platform breaks aim and standing up exposes Ren again', () => {
  const g = watchingLift();
  g.guard = pt(3, 4);
  g.heading = 0;
  g.pos = pt(3, 6);
  g.quiet = false;
  wait(g, 0.42);
  expect(g.mode).toBe('aim');
  expect(g.canDuckOutOfSight).toBe(true);
  g.quiet = true;
  wait(g, 0.1);
  expect(g.mode).toBe('report');
  expect(g.inSight).toBe(false);
  wait(g, 2.72); // The guard finishes reporting the lost contact.
  g.quiet = false;
  expect(g.sees(g.pos)).toBe(true);
});
it('the rattling platform masks a barrel scrape but the same noisy move alone attracts a search', () => {
  const solo = mission();
  moveBarrel(solo);
  expect(solo.audio).toContain('scrape');
  expect(solo.target).toEqual(fixed.service);
  expect(solo.mode).toBe('investigate');
  expect(solo.barrel).toEqual(pt(1, 7));
  expect(solo.use('barrel')).toBe(false);
  const masked = mission();
  masked.interact('cart');
  arriveAtRelay(masked);
  wait(masked, 0.27);
  moveBarrel(masked);
  expect(masked.audio).toContain('scrape');
  expect(masked.cartRattle).toBeGreaterThan(0);
  expect(masked.mode).toBe('inspect');
  expect(masked.target).toEqual(masked.cart);
  masked.interact('service');
  arriveAtRelay(masked);
  expect(masked.inRelay).toBe(true);
  expect(masked.seen).toBe(0);
  expect(masked.sees(fixed.service)).toBe(false);
  wait(masked, 1);
  expect(masked.cartRattle).toBe(0);
  expect(masked.doorLocked).toBe(false);
});
it('keeps the barrel solid when there is no space to push it', () => {
  const g = mission();
  g.pos = pt(3, 7);
  g.guard = pt(1, 7);
  expect(g.use('barrel')).toBe(false);
  expect(g.canService).toBe(false);
  expect(g.barrel).toEqual(fixed.service);
});

it('moves continuously down and back up the same shaft in warehouse coordinates', () => {
  const g = mission();
  maskScrape(g);
  moveBarrel(g);
  expect(g.relayReveal).toBe(0);
  for (const down of [true, false]) {
    if (down) g.interact('service');
    else {
      g.operateRelay('exit');
    }
    let height = g.ladderHeight;
    for (let i = 0; i < 400 && g.route.length; i++) {
      g.tick(1 / 60);
      const change = (g.ladderHeight - height) * (down ? -1 : 1);
      expect(change).toBeGreaterThanOrEqual(-1e-8);
      expect(change).toBeLessThan(0.06);
      if (g.changingFloor) expect(g.pos).toEqual(fixed.service);
      height = g.ladderHeight;
    }
    expect(g.inRelay).toBe(down);
    expect(g.relayReveal).toBe(down ? 1 : 0);
    expect(height).toBeCloseTo(down ? -relayDepth : 0);
  }
});

it('requires a completed inspection, even if the guard heard the scrape', () => {
  const g = mission();
  moveBarrel(g);
  g.interact('service');
  arriveAtRelay(g);
  expect(g.checkingHatch).toBe(true);
  expect(g.doorLocked).toBe(false);
  expect(g.noise(fixed.radio, 10)).toBe(true);
  wait(g, 6);
  expect(g.doorLocked).toBe(false);
});

it('keeps 09 locked after the patrol leaves even if the sensors are switched off', () => {
  const g = mission(['magnet']);
  service(g);
  expect(g.security).toBe('off');
  expect(g.mode).toBe('patrol');
  expect(g.audio).toContain('radio');
  expect(g.doorLocked).toBe(true);
  g.pos = pt(2, 3);
  g.interact('door');
  expect(g.queued).toBeUndefined();
  expect(g.use('door')).toBe(false);
  expect(g.magnetic('door')).toBe(false);
  expect(g.use('door', true)).toBe(false);
  expect(g.open).toBe(false);
  expect(path(g, g.pos, pt(2, 2))).toBeUndefined();
});

it('intercepts a climb back up while the guard is still at the hatch', () => {
  const g = mission();
  moveBarrel(g);
  g.interact('service');
  arriveAtRelay(g);
  expect(g.checkingHatch).toBe(true);
  g.operateRelay('exit');
  arriveAtRelay(g);
  expect(g.outcome).toBe('lost');
});

it('does not report a closed hatch when the guard investigates the barrel alone', () => {
  const g = mission();
  moveBarrel(g);
  g.pos = pt(0, 5);
  expect(g.use('locker')).toBe(true);
  wait(g, 3.8);
  expect(g.guard).toEqual(fixed.service);
  expect(g.mode).toBe('search');
  expect(g.hatchOpen).toBe(false);
  wait(g, 4);
  expect(g.doorLocked).toBe(false);
});

it.each([true, false])('requires the patrol badge even when locking down 09 from the hatch, spare=%s', spare => {
  const g = mission();
  moveBarrel(g);
  g.interact('service');
  arriveAtRelay(g);
  expect(g.checkingHatch).toBe(true);
  g.hasCard = true;
  g.cabinet.empty = spare;
  g.open = true;
  wait(g, 1.2);
  expect(g.doorLocked).toBe(spare);
  expect(g.open).toBe(!spare);
  expect(g.sensorsArmed).toBe(spare);
});

it('checks the ladder from the rim and catches Ren if he waits in the beam', () => {
  const g = mission();
  moveBarrel(g);
  g.interact('service');
  arriveAtRelay(g);
  expect(dist(g.guard, fixed.service)).toBe(1);
  wait(g, 0.45);
  expect(g.mode).toBe('sweep');
  expect(g.flashlight).toBeDefined();
  expect(g.doorLocked).toBe(true);
  expect(g.detected).toBe(0);
  wait(g, 1);
  expect(g.inBeam).toBe(true);
  expect(g.detected).toBeGreaterThan(0);
  wait(g, 2);
  expect(g.outcome).toBe('lost');
  expect(g.seen).toBe(1);
});

it('allows a retreat towards the cable during recognition and a safe climb after the sweep', () => {
  const g = mission();
  moveBarrel(g);
  g.interact('service');
  arriveAtRelay(g);
  wait(g, 1.08);
  expect(g.inBeam).toBe(true);
  g.operateRelay('wires');
  wait(g, .75);
  expect(g.mode).toBe('sweep');
  expect(g.inBeam).toBe(false);
  arriveAtRelay(g);
  expect(g.security).toBe('off');
  expect(g.inBeam).toBe(false);
  wait(g, 3);
  expect(g.flashlight).toBeUndefined();
  g.operateRelay('exit');
  arriveAtRelay(g);
  expect(g.inRelay).toBe(false);
  expect(g.seen).toBe(0);
  expect(g.doorLocked).toBe(true);
});

it('the flashlight consumes Last Chance once without revealing a basement tile to warehouse pathfinding', () => {
  const g = mission(['chance']);
  moveBarrel(g);
  g.interact('service');
  arriveAtRelay(g);
  wait(g, 2);
  expect(g.doorLocked).toBe(true);
  expect(g.chanceReady).toBe(false);
  expect(g.seen).toBe(0);
  expect(g.mode).toBe('report');
  expect(g.flashlight).toBeUndefined();
  expect(g.target).toEqual(g.guard);
});
it('the platform prevents both the report and the sweep even if Ren lingers on the landing', () => {
  const g = mission();
  maskScrape(g);
  moveBarrel(g);
  g.interact('service');
  arriveAtRelay(g);
  wait(g, 8);
  expect(g.inRelay).toBe(true);
  expect(g.seen).toBe(0);
  expect(g.doorLocked).toBe(false);
  expect(g.outcome).toBe('');
});
