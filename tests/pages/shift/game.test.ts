import { expect, it } from 'vitest';
import {
  forecastPatrol,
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
} from '../../../src/entities/shift';
function mission(loadout: Mod[] = [], armor = false) {
  const game = new Game(loadout, armor, { staffed: false });
  game.started = true;
  game.player.quiet = true;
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
  expect(g.player.go(pt(x, y))).toBe(true);
  for (let n = 0; g.player.route.length && !g.outcome && n < 1200; n++) g.tick(1 / 60);
}
function use(g: Game, id: Item, magnet = false) {
  wait(g, 0.3);
  expect(g.actions.use(id, magnet)).toBe(true);
  wait(g, 0.3);
  if (g.lift.departing) wait(g, 1.5);
}
function arriveAtRelay(g: Game) {
  for (let n = 0; n < 900 && !g.outcome && (g.player.route.length || g.ventilation.order || g.devices.cutting); n++) g.tick(1 / 60);
}
function moveBarrel(g: Game) {
  g.actions.interact('barrel');
  arriveAtRelay(g);
  wait(g, 0.6);
  expect(g.props.canService).toBe(true);
}
// The shifted hatch is beyond earshot from the initial patrol stop.
function approachHatch(g: Game) {
  g.patrolGuard.pos = pt(4, 7);
  g.patrolGuard.heading = Math.PI;
  g.patrolGuard.wait = 0;
}
function audibleBarrel(g: Game) {
  approachHatch(g);
  moveBarrel(g);
}
function maskScrape(g: Game) {
  for (let push = 0; push < 2; push++) {
    g.actions.interact('cart');
    arriveAtRelay(g);
    wait(g, 0.27);
  }
}
function service(g: Game) {
  moveBarrel(g);
  g.actions.interact('service');
  arriveAtRelay(g);
  expect(g.ventilation.inside).toBe(true);
  expect(g.security.state).toBe('armed');
  g.ventilation.operate('wires');
  arriveAtRelay(g);
  expect(g.security.state).toBe('off');
  wait(g, .23);
  g.ventilation.operate('exit');
  arriveAtRelay(g);
  expect(g.ventilation.inside).toBe(false);
  expect(g.player.pos).toEqual(fixed.service);
}
it('boards in quiet mode behind the cart with the outer edges of the shaft clear', () => {
  const g = new Game();
  g.lift.board();
  expect(g.player.quiet).toBe(true);
  expect(g.props.cart).toEqual(pt(5, 5));
  g.advanceFrame(4);
  expect(g.lift.moving).toBe(false);
  expect(g.player.pos).toEqual(pt(6, 7));
  expect(g.vision.seen).toBe(0);
  for (const n of [6, 7]) {
    expect(path(g, pt(6, n), pt(5, n))).toEqual([pt(5, n)]);
  }
  expect(path(g, pt(6, 6), pt(6, 5))).toEqual([pt(6, 5)]);
  expect(path(g, pt(7, 6), pt(7, 5))).toBeUndefined();
  expect(path(g, pt(7, 6), pt(8, 5))).toEqual([pt(8, 6), pt(8, 5)]);
});

it('leaves cover on both flanks and keeps the barrel out of the left escape lane', () => {
  const g = mission();
  expect(ray(g, pt(4, 7), pt(4, 9))).toBe(false);
  expect(ray(g, pt(9, 5), pt(11, 5))).toBe(false);
  g.player.pos = pt(2, 7);
  expect(g.actions.use('barrel')).toBe(true);
  expect(g.props.barrel).toEqual(pt(1, 8));
  expect(path(g, fixed.service, pt(4, 9))).toEqual([pt(3, 8), pt(3, 9), pt(4, 9)]);
});

it('starts facing the rack, then scans the lift behind real cover', () => {
  const g = mission();
  expect(g.patrol.checkingRack).toBe(true);
  expect(g.vision.sees(pt(6, 5))).toBe(false);
  wait(g, 2);
  expect(g.vision.sees(pt(6, 5))).toBe(true);
  expect(g.vision.sees(g.player.pos)).toBe(false);
  expect(ray(g, g.patrolGuard.pos, g.player.pos)).toBe(false);
  // A guard outflanking the stack sees Ren even with no player input.
  g.patrolGuard.pos = pt(6, 5);
  g.patrolGuard.heading = 0;
  wait(g, 0.72);
  expect(g.player.trail).toHaveLength(1);
  expect(g.patrol.mode).toBe('aim');
});
it('gives time to observe from the lift, but punishes a blind rush', () => {
  const g = mission();
  wait(g, 63);
  expect(g.vision.seen).toBe(0);
  expect(g.outcome).toBe('');
  const hurry = mission();
  walk(hurry, 2, 3);
  expect(hurry.outcome).toBe('lost');
});
it('the same one-tap route fails on the return if started early and works after waiting', () => {
  function run(delay: number, push = true) {
    const g = mission();
    g.vault.hasCard = g.bay.cabinet.empty = true;
    if (push) maskScrape(g);
    else wait(g, 21); // The patrol is out of earshot at this point.
    service(g);
    expect(g.vault.doorLocked).toBe(false);
    wait(g, delay);
    walk(g, 1, 6);
    if (delay === .8) expect(g.vision.seen).toBe(0);
    function tap(id: Item) {
      wait(g, 0.3);
      g.actions.interact(id);
      for (let n = 0; g.player.route.length && !g.outcome && n < 1200; n++) g.tick(1 / 60);
    }
    tap('door');
    expect(g.vault.open).toBe(true);
    tap('case');
    expect(g.cargo.carried).toBe(true);
    wait(g, 0.3);
    walk(g, 2, 3);
    if (g.outcome) return g;
    tap('door');
    expect(g.vault.open).toBe(false);
    tap('lift');
    if (g.lift.departing) wait(g, 1.5);
    return g;
  }
  const early = run(.8);
  expect(early.outcome).toBe('lost');
  expect(early.vision.seen).toBe(1);
  const timed = run(3, false);
  expect(timed.outcome).toBe('won');
  expect(timed.vision.seen).toBe(0);
  const g = run(1.4);
  expect(g.outcome).toBe('won');
  expect(g.vision.seen).toBe(0);
});
function stealAtDoor() {
  const g = mission();
  walk(g, 2, 6);
  wait(g, 0.8);
  walk(g, 2, 4);
  wait(g, 1.25);
  expect(g.patrolGuard.pos).toEqual(pt(2, 3));
  expect(g.reader.cardCheck).toBe(1);
  expect(g.theft.steal()).toBe(false);
  expect(g.vault.open).toBe(true);
  expect(g.security.sensorsArmed).toBe(false);
  wait(g, 1);
  expect(g.theft.steal()).toBe(true);
  expect(g.theft.steal()).toBe(false);
  expect(g.events.effect?.kind).toBe('steal');
  expect(g.vault.open).toBe(false);
  expect(g.vault.guardHasCard).toBe(false);
  return g;
}

it('allows a clean empty-kit extraction with a stolen pass and no hatch, but the guard still blocks the door', () => {
  const rush = stealAtDoor();
  rush.actions.interact('door');
  wait(rush, 1);
  expect(rush.outcome).toBe('');
  expect(rush.player.pos).toEqual(pt(2, 4));
  expect(rush.player.queued).toBeUndefined();
  expect(rush.events.msg).toContain('Дай ему отойти');
  expect(rush.security.state).toBe('armed');

  const g = stealAtDoor();
  wait(g, 2.1);
  g.actions.interact('door');
  arriveAtRelay(g);
  expect(g.vault.open).toBe(true);
  expect(g.security.state).toBe('off');
  expect(g.events.effect?.kind).toBe('scan');
  expect(g.patrol.mode).toBe('patrol');
  wait(g, 0.55);
  g.actions.interact('case');
  arriveAtRelay(g);
  expect(g.cargo.carried).toBe(true);
  wait(g, 0.45);
  g.actions.interact('lift');
  arriveAtRelay(g);
  wait(g, 1.6);
  expect(g.outcome).toBe('won');
  expect(g.vision.seen).toBe(0);
  expect(g.props.barrel).toBe(fixed.service);
  expect(g.devices.wireCutAt).toBe(Infinity);
  const retry = mission();
  expect(retry.vault.hasCard).toBe(false);
  expect(retry.security.sensorsArmed).toBe(true);
  expect(retry.vault.open).toBe(false);
});

it('accepts a single early theft order, waits for the pass and stops at the guard’s back', () => {
  const g = mission();
  walk(g, 2, 6);
  wait(g, 0.8);
  walk(g, 2, 5);
  wait(g, 1.4);
  expect(g.reader.cardCheck).toBeGreaterThan(0);
  expect(g.theft.theftStep).toEqual(pt(2, 4));
  g.theft.request();
  wait(g, 0.65);
  expect(g.player.pos).toEqual(pt(2, 4));
  expect(g.theft.pending).toBe(true);
  expect(g.vault.hasCard).toBe(false);
  wait(g, 0.7);
  expect(g.vault.hasCard).toBe(true);
  expect(g.theft.pending).toBe(false);
  expect(g.patrolGuard.suspicion).toBe(0);
  expect(g.vault.open).toBe(false);
});

it.each(['turn', 'leave'])('keeps a quick theft order when the guard changes position (%s)', reason => {
  const g = mission();
  wait(g, 5.6);
  g.player.pos = pt(2, 4);
  g.theft.request();
  if (reason === 'turn') g.patrolGuard.heading = Math.PI / 2;
  else g.patrolGuard.pos = pt(4, 3);
  g.theft.check();
  expect(g.theft.approaching).toBe('patrol');
  expect(g.player.route.length).toBeGreaterThan(0);
  expect(g.vault.hasCard).toBe(false);
  g.theft.request();
  expect(g.theft.pending).toBe(false);
  expect(g.player.route).toEqual([]);
});

it.each(['cancel', 'move', 'stand'])(
  'drops a pending theft on %s without following the guard',
  (reason) => {
    const g = mission();
    wait(g, 5.6);
    g.player.pos = pt(2, 4);
    g.theft.request();
    expect(g.theft.pending).toBe(true);
    if (reason === 'cancel') g.theft.request();
    if (reason === 'move') g.player.go(pt(2, 5));
    if (reason === 'stand') g.player.quiet = false;
    wait(g, 1);
    expect(g.theft.pending).toBe(false);
    expect(g.vault.hasCard).toBe(false);
    expect(g.player.pos).toEqual(pt(2, reason === 'move' ? 5 : 4));
    expect(g.player.route).toEqual([]);
  },
);

it('cancels the old route when stealing mid-step, even on a collision course', () => {
  const g = mission();
  wait(g, 6.5);
  g.player.pos = pt(2, 4);
  g.player.go(pt(1, 3));
  wait(g, 0.12);
  expect(g.player.pos.y).toBeLessThan(4);
  g.theft.request();
  wait(g, 0.6);
  expect(g.vault.hasCard).toBe(true);
  expect(g.player.pos).toEqual(pt(2, 4));
  expect(g.player.route).toEqual([]);
  expect(g.outcome).toBe('');
});

it('brakes instead of running into a guard who turned before the tap ended', () => {
  const g = mission();
  wait(g, 6.5);
  g.player.pos = pt(2, 4);
  g.player.go(pt(1, 3));
  wait(g, 0.12);
  g.patrolGuard.heading = Math.PI / 2;
  g.theft.request();
  expect(g.vault.hasCard).toBe(false);
  expect(g.theft.pending).toBe(false);
  expect(g.player.route).toEqual([pt(2, 4)]);
});

it('can also take the pass during the paperwork stop and use the radio to cover the return', () => {
  const g = mission();
  wait(g, 13.5);
  walk(g, 5, 2);
  wait(g, 0.4);
  expect(g.patrolGuard.pos).toEqual(pt(5, 1));
  expect(g.theft.steal()).toBe(true);
  for (const id of ['radio', 'door', 'case', 'lift'] as const) {
    wait(g, id === 'lift' ? 1.5 : 0.5);
    g.actions.interact(id);
    arriveAtRelay(g);
  }
  wait(g, 1.6);
  expect(g.outcome).toBe('won');
  expect(g.vision.seen).toBe(0);
  expect(g.security.state).toBe('off');
});

it('checks posture, range, the current facing and physical barriers at the instant of theft', () => {
  const g = mission();
  g.patrolGuard.pos = pt(4, 1);
  g.patrolGuard.heading = Math.PI / 2;
  g.player.pos = pt(3, 1); // Sight crosses the railing, hands cannot.
  expect(g.theft.steal()).toBe(false);
  g.patrolGuard.pos = pt(2, 3);
  g.patrolGuard.heading = 0;
  g.player.pos = pt(2, 2);
  expect(g.theft.steal()).toBe(false);
  g.player.pos = pt(2, 4);
  expect(g.theft.steal()).toBe(false);
  g.patrolGuard.heading = Math.PI;
  g.player.quiet = false;
  expect(g.theft.steal()).toBe(false);
  g.player.quiet = true;
  g.player.pos = pt(2, 5);
  expect(g.theft.steal()).toBe(false);
  g.player.pos = pt(2, 4);
  expect(g.theft.canSteal).toBe(true);
  g.patrolGuard.heading = 0;
  expect(g.theft.steal()).toBe(false);
  expect(g.vault.hasCard).toBe(false);
  expect(g.player.route).toEqual([]);
});

it('requires a local scan and never clears a lockdown or alarm', () => {
  const g = mission(['magnet']);
  g.player.pos = pt(2, 4);
  g.vault.hasCard = true;
  expect(g.actions.use('door', true)).toBe(false);
  expect(g.vault.open).toBe(false);
  expect(g.security.state).toBe('armed');
  expect(g.actions.use('door')).toBe(false);
  g.player.pos = pt(2, 3);
  expect(g.actions.use('door')).toBe(true);
  expect(g.security.state).toBe('off');
  expect(g.vault.open).toBe(true);
  expect(g.actions.use('door')).toBe(true);
  expect(g.vault.open).toBe(false);
  expect(g.security.sensorsArmed).toBe(true);

  const locked = mission();
  locked.vault.hasCard = true;
  locked.player.pos = pt(2, 3);
  locked.vault.doorLocked = true;
  expect(locked.actions.use('door')).toBe(false);
  expect(locked.vault.open).toBe(false);
  expect(locked.security.state).toBe('armed');
  locked.vault.doorLocked = false;
  locked.security.circuit = 'alarm';
  expect(locked.actions.use('door')).toBe(true);
  expect(locked.security.alarm).toBe(true);
});

it('requires 09 on both sides and rearms the beams when Ren closes the shutter inside', () => {
  const g = mission(['magnet']);
  for (const y of [2, 3]) {
    g.player.pos = pt(2, y);
    expect(g.actions.use('door')).toBe(false);
    expect(g.actions.use('door', true)).toBe(false);
    expect(g.security.sensorsArmed).toBe(true);
    expect(g.vault.open).toBe(false);
  }
  g.vault.hasCard = true;
  expect(g.actions.use('door')).toBe(true);
  expect(g.security.sensorsArmed).toBe(false);
  walk(g, 2, 2);
  expect(g.actions.use('door')).toBe(true);
  wait(g, .25);
  expect(g.vault.shutterTravel).toBeGreaterThan(0);
  expect(g.security.sensorsArmed).toBe(false);
  wait(g, .3);
  expect(g.vault.shutterTravel).toBe(0);
  expect(g.security.sensorsArmed).toBe(true);
  expect(g.vault.open).toBe(false);
  expect(g.actions.use('door')).toBe(true);
  expect(g.security.sensorsArmed).toBe(false);
});

it('a magnetic run across the railing never opens the door', () => {
  const g = mission(['magnet']);
  wait(g, 22);
  walk(g, 4, 1);
  expect(g.equipment.magnetic('case')).toBe(false);
  g.actions.interact('rail');
  arriveAtRelay(g);
  walk(g, 2, -1);
  use(g, 'case', true);
  g.actions.interact('rail');
  arriveAtRelay(g);
  walk(g, 6, 7);
  use(g, 'lift');
  expect(g.vault.open).toBe(false);
  expect(g.outcome).toBe('won');
});
it('a blink can skip entry, but walking out still requires 09', () => {
  const g = mission(['blink']);
  maskScrape(g);
  service(g);
  // Get out before the returning patrol sees the open shutter.
  wait(g, .6);
  walk(g, 4, 2);
  wait(g, 0.4);
  expect(g.equipment.blink(pt(2, 1))).toBe(true);
  expect(g.equipment.blink(pt(3, 1))).toBe(false);
  walk(g, 1, -1);
  use(g, 'case');
  walk(g, 2, 2);
  expect(g.actions.use('door')).toBe(false);
  g.vault.hasCard = true;
  use(g, 'door');
  walk(g, 6, 7);
  use(g, 'lift');
  expect(g.outcome).toBe('won');
});
it('distinguishes solid shutters, open doorways, sight over the rail, and floor access', () => {
  const g = mission(mods);
  g.player.pos = pt(2, 3);
  expect(g.equipment.blink(pt(2, 1))).toBe(false);
  expect(g.actions.use('case', true)).toBe(false);
  expect(path(g, g.player.pos, pt(2, 1))).toBeUndefined();
  expect(g.actions.use('door', true)).toBe(false);
  g.vault.hasCard = true;
  expect(g.actions.use('door')).toBe(true);
  expect(path(g, g.player.pos, pt(2, 1))).toHaveLength(2);
  expect(g.actions.use('door', true)).toBe(true);
  expect(g.security.sensorsArmed).toBe(true);
  expect(ray(g, pt(4, 1), pt(3, 1))).toBe(true);
  expect(path(g, pt(4, 1), pt(3, 1))).toBeUndefined();
});
it('keeps the loadout binding and never auto-picks up an item', () => {
  const g = mission();
  g.player.pos = pt(4, 1);
  expect(g.actions.use('case', true)).toBe(false);
  expect(g.equipment.blink(pt(2, 1))).toBe(false);
  expect(g.equipment.activate('optic')).toBe(false);
  expect(g.actions.approach('case')).toBe(false);
  g.player.pos = pt(2, 1);
  wait(g, 1);
  expect(g.cargo.carried).toBe(false);
  expect(g.actions.use('lift')).toBe(false);
});
it('delays the radio lure and predicts its effects without changing the present', () => {
  const g = mission(['optic']);
  g.player.pos = pt(1, 6);
  expect(g.actions.use('radio')).toBe(true);
  const forecast = forecastPatrol(g);
  expect(g.time).toBe(0);
  expect(g.patrol.mode).toBe('patrol');
  g.player.hidden = true;
  wait(g, 3.1);
  expect(g.patrol.mode).toBe('investigate');
  expect(g.patrol.target).toEqual(pt(1, 6));
  wait(g, 2.9);
  expect(dist(g.patrolGuard.pos, forecast.at(-1)!)).toBeLessThan(0.35);
});
it('moves the cart along its rail, changing visibility and walking routes', () => {
  const g = mission(['magnet']);
  g.player.pos = pt(3, 5);
  expect(ray(g, pt(5, 4), pt(5, 6))).toBe(false);
  expect(g.actions.use('cart', true)).toBe(true);
  expect(g.props.cart).toEqual(pt(4, 5));
  expect(ray(g, pt(5, 4), pt(5, 6))).toBe(true);
  expect(path(g, pt(5, 5), pt(4, 5))).toBeUndefined();
  expect(g.actions.use('cart', false, -1)).toBe(false);
  expect(g.actions.use('cart', false, 1)).toBe(false);
  g.player.pos = pt(6, 5);
  expect(g.equipment.magnetic('cart')).toBe(false);
  expect(g.actions.use('cart', true)).toBe(false);
  expect(g.props.cart).toEqual(pt(4, 5));
});
it('allows the player to hide and directs the guard to restore power', () => {
  const g = mission();
  g.player.pos = pt(1, 4);
  expect(g.actions.use('locker')).toBe(true);
  wait(g, 5);
  expect(g.player.hidden).toBe(true);
  expect(g.player.go(pt(1, 5))).toBe(true);
  expect(g.player.hidden).toBe(false);
  wait(g, 0.6);
  expect(g.player.pos).toEqual(pt(1, 5));
  g.player.pos = pt(7, 1);
  expect(g.actions.use('light')).toBe(true);
  expect(g.props.power).toBe(false);
  expect(g.patrol.mode).toBe('repair');
  g.player.pos = pt(1, 4);
  g.player.hidden = true;
  wait(g, 11);
  expect(g.props.power).toBe(true);
});
it('keeps the case protected through a blackout, including while the guard is repairing the breaker', () => {
  const g = mission();
  g.player.pos = pt(7, 1);
  g.actions.interact('light');
  expect(g.props.power).toBe(false);
  expect(g.patrol.mode).toBe('repair');
  expect(g.security.sensorsArmed).toBe(true);
  g.player.pos = pt(0, 0);
  g.tick(1 / 60);
  expect(g.security.alarm).toBe(true);
  expect(g.security.dispatchReport).toContain('Тревога');
});
it.each([true, false])('starts diagnostics only on arrival, including on backup power=%s', (power) => {
  const g = mission();
  g.props.power = power;
  g.player.pos = pt(6, 1);
  g.actions.interact('computer');
  expect(g.player.route).toEqual([pt(5, 1)]);
  expect(g.security.diagnosticLeft).toBe(0);
  expect(g.security.sensorsArmed).toBe(true);
  for (let n = 0; g.player.route.length && !g.outcome && n < 120; n++) g.tick(1 / 60);
  expect(g.security.readingDispatch).toBe(true);
  expect(g.events.audio).toContain('terminal');
  expect(seconds(g.security.diagnosticLeft)).toBe(8);
  expect(g.security.sensorsArmed).toBe(false);
  expect(g.vault.open).toBe(false);
  expect(g.props.power).toBe(power);
  expect(g.props.canShiftBarrel).toBe(true);
  expect(g.player.go(pt(6, 1))).toBe(true);
  wait(g, 0.25);
  const remaining = g.security.diagnosticLeft;
  g.actions.interact('computer');
  expect(g.player.route.at(-1)).toEqual(pt(6, 1));
  expect(g.security.diagnosticLeft).toBe(remaining);
  expect(g.security.readingDispatch).toBe(false);
});
it('restores the beams after eight seconds of play and permits a fresh cycle', () => {
  const g = mission();
  // Keep the patrol out of sight while Ren waits through a full cycle.
  g.patrolGuard.pos = pt(2, 4);
  g.patrolGuard.heading = Math.PI;
  g.patrolGuard.wait = 10;
  g.player.pos = pt(5, 1);
  g.actions.interact('computer');
  for (let second = 8; second > 0; second--) {
    expect(g.security.diagnosticSeconds).toBe(second);
    for (let i = 0; i < 60; i++) g.advanceFrame(pace / 60);
  }
  expect(g.security.sensorsArmed).toBe(true);
  expect(g.security.diagnosticSeconds).toBe(0);
  expect(g.events.audio.filter((s) => s === 'countdown')).toHaveLength(3);
  expect(g.events.msg).toContain('снова активны');
  expect(g.security.missingReported).toBe(false);
  expect(g.security.alarm).toBe(false);
  g.actions.interact('computer');
  expect(g.security.diagnosticSeconds).toBe(8);
  expect(mission().security.sensorsArmed).toBe(true);
});
it('trips the sensors at expiry inside the perimeter even when Ren is stationary', () => {
  const g = mission();
  g.player.pos = pt(5, 1);
  g.actions.interact('computer');
  g.player.pos = pt(0, 0);
  g.patrolGuard.wait = 10; // No overlapping badge check at the moment of expiry.
  wait(g, 8 * pace - 1 / 60);
  expect(g.security.alarm).toBe(false);
  g.tick(1 / 60);
  expect(g.security.alarm).toBe(true);
  g.player.pos = pt(5, 1);
  g.actions.interact('computer');
  expect(g.security.alarm).toBe(true);
  expect(g.security.diagnosticLeft).toBe(0);
});
it('keeps the card override active while the door stays open past diagnostic expiry', () => {
  const g = mission();
  g.player.pos = pt(5, 1);
  g.vault.hasCard = true;
  g.actions.interact('computer');
  expect(g.vault.canScanCard).toBe(true);
  expect(g.security.state).toBe('armed');
  g.player.pos = pt(2, 3);
  expect(g.actions.use('door')).toBe(true);
  expect(g.security.state).toBe('off');
  expect(g.security.diagnosticLeft).toBe(0);
  g.player.pos = pt(5, 1);
  g.actions.interact('computer');
  expect(g.security.dispatchReport).toContain('отключены');
  expect(g.security.diagnosticLeft).toBe(0);
  g.player.pos = pt(1, -1);
  g.actions.interact('case');
  expect(g.cargo.carried).toBe(true);
  wait(g, 9 * pace);
  expect(g.security.missingReported).toBe(false);
  expect(g.security.state).toBe('off');
});
it.each([false, true])(
  'reports the empty stand once at expiry, even on backup power (dropped: %s)',
  (drop) => {
    const g = mission();
    g.patrolGuard.pos = pt(2, 4);
    g.patrolGuard.wait = 20;
    g.props.power = false;
    g.player.pos = pt(5, 1);
    g.actions.interact('computer');
    g.player.pos = pt(1, -1);
    g.actions.interact('case');
    expect(g.cargo.carried).toBe(true);
    if (drop) expect(g.cargo.drop()).toBe(true);
    g.player.pos = pt(2, -1); // Clear the perimeter before power returns.
    wait(g, 8 * pace - 1 / 60);
    forecastPatrol(g);
    expect(g.security.missingReported).toBe(false);
    expect(g.events.audio).not.toContain('radio');
    g.tick(1 / 60);
    expect(g.security.diagnosticLeft).toBe(0);
    expect(g.security.missingReported).toBe(true);
    expect(g.patrol.mode).toBe('intercept');
    expect(g.patrol.target).toEqual(pt(6, 6));
    expect(g.security.alarm).toBe(false);
    expect(g.vision.seen).toBe(0);
    expect(g.events.noise(pt(1, 6), 10)).toBe(true);
    wait(g, 1);
    expect(g.patrol.mode).toBe('investigate');
    expect(g.events.audio.filter((s) => s === 'radio')).toHaveLength(1);
  },
);
it('leaves the lift after six seconds if no one is spotted', () => {
  const g = mission();
  g.player.pos = pt(2, -1);
  g.cargo.parcel = { kind: 'ren' };
  g.security.diagnosticLeft = 1 / 60;
  for (let i = 0; i < 900 && g.patrol.mode !== 'watchLift'; i++) g.tick(1 / 60);
  expect(g.patrol.mode).toBe('watchLift');
  expect(g.patrolGuard.pos).toEqual(pt(6, 6));
  expect(seconds(g.patrolGuard.wait)).toBeCloseTo(6);
  wait(g, 6 * pace + 0.1);
  expect(g.patrol.mode).toBe('patrol');
  expect(g.vision.seen).toBe(0);
});
it('never breaks an existing line of fire to go to the lift', () => {
  const g = mission();
  g.patrolGuard.pos = pt(4, 3);
  g.player.pos = pt(4, 2);
  g.patrolGuard.heading = Math.PI;
  g.patrol.assign('aim', g.player.pos);
  g.aim.shot = 0.7;
  g.security.diagnosticLeft = 1 / 60;
  g.cargo.parcel = { kind: 'ren' };
  g.tick(1 / 60);
  expect(g.patrol.mode).toBe('aim');
  expect(g.aim.shot).toBeLessThan(0.7);
});
function diagnosticReturn(exit: 'rail' | 'door') {
  const g = mission();
  const tap = (id: Item) => {
    g.actions.interact(id);
    arriveAtRelay(g);
  };
  g.vault.hasCard = g.bay.cabinet.empty = exit === 'door';
  wait(g, 3);
  tap('computer');
  const start = g.time;
  expect(g.security.diagnosticSeconds).toBe(8);
  wait(g, .3);
  tap('rail');
  wait(g, .3);
  tap('case');
  expect(seconds(g.time - start)).toBeCloseTo(5.36, 2);
  expect(g.cargo.carried).toBe(true);
  expect(seconds(g.security.diagnosticLeft)).toBeCloseTo(8 - seconds(g.time - start));
  wait(g, .3);
  if (!g.vault.hasCard) {
    g.actions.interact('door');
    expect(g.player.route).toHaveLength(0);
    expect(g.events.msg).toContain('пропуск №09');
    wait(g, .3);
  }
  tap(exit);
  wait(g, .3);
  expect(g.vault.open).toBe(g.vault.hasCard);
  expect(g.security.sensorsArmed).toBe(!g.vault.hasCard);
  expect(g.security.missingReported).toBe(true);
  expect(['intercept', 'watchLift']).toContain(g.patrol.mode);
  expect(g.vision.seen).toBe(0);
  return g;
}
it.each(['rail', 'door'] as const)('intercepts a direct return after diagnostics via the %s', (exit) => {
  const g = diagnosticReturn(exit);
  g.actions.interact('lift');
  arriveAtRelay(g);
  wait(g, 2);
  expect(g.outcome).toBe('lost');
  expect(g.vision.seen).toBe(1);
  expect(g.security.alarm).toBe(false);
});
it.each(['rail', 'door'] as const)('allows a clean escape after diagnostics via the %s', (exit) => {
  const g = diagnosticReturn(exit);
  if (exit === 'rail') expect(g.equipment.throwBolt(pt(3, 5))).toBe(true);
  else wait(g, 3);
  g.actions.interact(exit === 'door' ? 'radio' : 'tunnel');
  arriveAtRelay(g);
  wait(g, .3);
  g.actions.interact('lift');
  arriveAtRelay(g);
  wait(g, 2);
  expect(g.outcome).toBe('won');
  expect(g.vault.hasCard).toBe(exit === 'door');
  expect(g.props.barrel).toBe(fixed.service);
  expect(g.vision.seen).toBe(0);
  expect(g.security.alarm).toBe(false);
});
it('keeps the planned vault and avoids a door hint on an early tap on K-17', () => {
  const g = mission();
  g.player.pos = pt(5, 1);
  g.actions.interact('computer');
  g.actions.interact('rail');
  wait(g, 0.2);
  g.actions.interact('case');
  expect(g.player.queued?.id).toBe('rail');
  expect(g.security.entryHintUntil).toBe(0);
  expect(g.events.msg).toContain('после прыжка');
});
it('does not send a quiet reader into the guard at the desk or leave a pending interaction', () => {
  const g = mission();
  g.player.pos = pt(5, 2);
  g.patrolGuard.pos = pt(5, 1);
  g.patrolGuard.heading = Math.PI;
  g.patrolGuard.wait = 4;
  g.actions.interact('computer');
  g.tick(1 / 60);
  expect(g.player.pos).toEqual(pt(5, 2));
  expect(g.player.queued).toBeUndefined();
  expect(g.player.route).toHaveLength(0);
  expect(g.events.msg).toContain('Охранник за компьютером');
  expect(g.patrolGuard.suspicion).toBe(0);
  expect(g.security.readingDispatch).toBe(false);
});
it('reads the actual door lock, bypass and missing case without changing the report on a cancelled approach', () => {
  const g = mission();
  g.player.pos = pt(7, 1);
  g.actions.interact('computer');
  g.player.stop();
  wait(g, 1.2);
  expect(g.events.audio).not.toContain('terminal');
  expect(g.security.diagnosticLeft).toBe(0);
  expect(g.security.readingDispatch).toBe(false);
  g.vault.doorLocked = true;
  expect(g.security.dispatchReport).toContain('заблокирована');
  g.security.circuit = 'off';
  expect(g.security.dispatchReport).toContain('отключены');
  g.cargo.parcel = { kind: 'ren' };
  expect(g.security.dispatchReport).toContain('пуста');
});
it('armor absorbs one hit and leaves time for an escape', () => {
  const g = watchingLift([], true);
  g.player.pos = pt(4, 4);
  wait(g, 1.1);
  expect(g.equipment.armor).toBe(false);
  expect(g.outcome).toBe('');
  wait(g, 2);
  expect(g.outcome).toBe('lost');
});
it('allows planning several waypoints and no diagonal shortcuts', () => {
  const g = mission();
  g.player.go(pt(4, 7));
  g.player.go(pt(1, 6), true);
  expect(g.player.route).toContainEqual(pt(4, 7));
  expect(g.player.route.at(-1)).toEqual(pt(1, 6));
  g.player.route.forEach((p, i) => expect(dist(p, g.player.route[i - 1] ?? g.player.pos)).toBe(1));
  g.player.stop();
  expect(g.player.route).toHaveLength(0);
  expect(g.targets.at('lift')).toEqual(fixed.lift);
});

it('checks for missing cargo in person and can be distracted on the way to the lift', () => {
  const g = mission();
  g.player.hidden = true;
  g.cargo.parcel = { kind: 'ren' };
  wait(g, 15);
  expect(g.security.missingReported).toBe(false);
  wait(g, 7.5);
  expect(g.patrol.mode).toBe('intercept');
  expect(g.patrol.target).toEqual(pt(6, 6));
  g.events.noise(pt(1, 6), 10);
  expect(g.patrol.mode).toBe('investigate');
  expect(g.patrol.target).toEqual(pt(1, 6));
});

it('retargets the breaker mid-step, finishes the current step, and switches power on arrival', () => {
  const g = mission();
  wait(g, 7.5);
  g.player.go(pt(4, 7));
  wait(g, 0.12);
  const first = g.player.route[0];
  const start = { ...g.player.pos };
  g.actions.interact('light');
  expect(g.player.pos).toEqual(start);
  expect(g.player.route[0]).toEqual(first);
  expect(g.player.route.at(-1)).toEqual(pt(7, 1));
  expect(g.player.focus).toBe('light');
  expect(g.player.queued?.id).toBe('light');
  wait(g, 7);
  expect(g.player.pos).toEqual(pt(7, 1));
  expect(g.player.queued).toBeUndefined();
  expect(g.props.power).toBe(false);
  expect(g.patrol.mode).toBe('repair');
});
it('treats a repeated tap in transit as one command', () => {
  const g = mission();
  wait(g, 19);
  g.actions.interact('light');
  const route = g.player.route.slice();
  wait(g, 0.1);
  g.actions.interact('light');
  expect(g.player.route).toEqual(route);
  expect(g.props.power).toBe(true);
  expect(g.player.queued?.id).toBe('light');
  forecastPatrol(g);
  expect(g.props.power).toBe(true);
  wait(g, 5.6);
  expect(g.player.pos).toEqual(pt(7, 1));
  expect(g.props.power).toBe(false);
  expect(g.player.queued).toBeUndefined();
  expect(g.events.msg).toContain('Свет погашен');
});
it('preserves planned turns and drops the interaction on stop or a new command', () => {
  const g = mission();
  g.player.go(pt(4, 7), true);
  g.actions.interact('light', true);
  expect(g.player.route).toContainEqual(pt(4, 7));
  const planned = g.player.route.slice();
  g.actions.interact('light');
  expect(g.player.route).toEqual(planned);
  expect(g.player.queued?.id).toBe('light');
  g.player.stop();
  expect(g.player.queued).toBeUndefined();
  expect(g.player.route).toHaveLength(0);
  g.actions.interact('light');
  g.player.go(pt(4, 7));
  expect(g.player.focus).toBeUndefined();
  expect(g.player.queued).toBeUndefined();
  g.actions.interact('light');
  g.actions.interact('radio');
  expect(g.player.focus).toBe('radio');
  expect(g.player.queued?.id).toBe('radio');
});
it('keeps walking if an inaccessible case is tapped, and does not cross a closed door', () => {
  const g = mission();
  g.player.go(pt(4, 7));
  const route = g.player.route.slice();
  g.actions.interact('case');
  expect(g.player.route).toEqual(route);
  expect(g.events.msg).toContain('пропуск №09');
  expect(g.cargo.carried).toBe(false);
});
it('explains a closed vault without committing the player to a route', () => {
  const g = mission();
  expect(g.cargo.behindDoor).toBe(true);
  g.actions.interact('case');
  expect(g.player.focus).toBe('case');
  expect(g.security.entryHintUntil).toBeGreaterThan(g.time);
  expect(g.player.queued).toBeUndefined();
  expect(g.player.route).toHaveLength(0);
  g.actions.interact('door');
  expect(g.player.queued).toBeUndefined();
  expect(g.player.route).toHaveLength(0);
  g.vault.hasCard = true;
  g.actions.interact('door');
  expect(g.security.entryHintUntil).toBe(0);
  expect(g.player.queued?.id).toBe('door');
  g.player.stop();
  expect(g.player.go(pt(2, 1))).toBe(false);
  expect(g.security.entryHintUntil).toBeGreaterThan(g.time);
  expect(g.player.go(pt(3, 7))).toBe(true);
  expect(g.security.entryHintUntil).toBe(0);
});
it('does not insist on the door after a vault or a dropped case', () => {
  const g = mission();
  g.player.pos = pt(3, 1);
  expect(g.cargo.behindDoor).toBe(false);
  g.player.pos = pt(4, 1);
  g.cargo.parcel = { kind: 'floor', p: pt(3, 1) };
  expect(g.cargo.behindDoor).toBe(false);
  g.actions.interact('case');
  expect(g.passages.transit?.id).toBe('rail');
});
it('does not reverse the requested toggle if the radio timer already went off', () => {
  const g = mission();
  g.player.pos = pt(2, 6);
  g.props.radioAt = g.time + 0.2;
  g.actions.interact('radio');
  wait(g, 0.6);
  expect(g.player.pos).toEqual(pt(1, 6));
  expect(g.props.radioAt).toBe(0);
  expect(g.player.queued).toBeUndefined();
});

it('waits for resume even when already next to an item', () => {
  const g = mission();
  g.player.pos = pt(1, 6);
  g.actions.interact('radio', true);
  expect(g.props.radioAt).toBe(0);
  expect(g.player.queued?.id).toBe('radio');
  wait(g, 0.1);
  expect(g.props.radioAt).toBeGreaterThan(3);
  expect(g.player.queued).toBeUndefined();
});

it('can make both A1 pushes directly from a quiet start', () => {
  const g = new Game();
  g.start();
  for (const x of [5, 4]) {
    g.actions.interact('cart');
    arriveAtRelay(g);
    expect(g.player.pos).toEqual(pt(x, 6));
    expect(g.props.cart).toEqual(pt(x - 1, 5));
    expect(g.player.quiet).toBe(true);
    expect(g.vision.seen).toBe(0);
    wait(g, .3 * pace);
  }
});

it('pushes the cart on arrival and reaches a free side at the end of the rail', () => {
  const g = mission();
  g.player.pos = pt(3, 5);
  g.patrolGuard.pos = pt(1, 2);
  g.patrolGuard.wait = 10;
  g.actions.interact('cart');
  wait(g, 2);
  expect(g.props.cart).toEqual(pt(4, 5));
  expect(g.props.cartMoved).toBe(true);
  g.actions.interact('cart');
  wait(g, 2);
  expect(g.props.cart).toEqual(pt(3, 5));
  g.actions.interact('cart');
  expect(g.player.queued).toBeUndefined();
  expect(g.props.cart).toEqual(pt(3, 5));
  expect(g.player.pos).not.toEqual(g.props.cart);
});

it('holds position while tracking a visible target and fires once', () => {
  const g = watchingLift();
  g.player.pos = pt(4, 5);
  wait(g, 0.65);
  expect(g.patrol.mode).toBe('aim');
  const guard = g.patrolGuard.pos;
  g.player.go(pt(4, 4));
  wait(g, 0.55);
  expect(g.patrolGuard.pos).toEqual(guard);
  expect(g.outcome).toBe('');
  wait(g, 0.25);
  expect(g.outcome).toBe('lost');
  expect(g.events.audio.filter((s) => s === 'shot')).toHaveLength(1);
  expect(g.aim.fired?.to).toEqual(pt(4, 4));
});

it('breaks aim behind the cart and reports in place without tracking Ren', () => {
  const g = watchingLift();
  g.player.pos = pt(4, 6);
  g.patrolGuard.heading = 0;
  wait(g, 0.65);
  expect(g.patrol.mode).toBe('aim');
  g.player.go(pt(6, 6));
  wait(g, 0.44);
  expect(g.patrol.mode).toBe('report');
  expect(g.aim.shot).toBe(0);
  const target = g.patrol.target;
  expect(target).toEqual(g.patrolGuard.pos);
  expect(g.events.noise(pt(1, 6), 10)).toBe(false);
  wait(g, 0.64);
  expect(g.player.pos).toEqual(pt(6, 6));
  expect(g.patrol.target).toEqual(target);
  expect(g.patrol.target).not.toEqual(g.player.pos);
  expect(g.aim.fired).toBeUndefined();
});

it('pauses mid-stride to aim and resumes the grid path after losing sight', () => {
  const g = mission();
  wait(g, 3.6);
  g.player.pos = pt(2, 3);
  g.patrolGuard.suspicion = 0.99;
  g.patrolGuard.heading = -Math.PI / 2;
  wait(g, 0.05);
  expect(g.patrol.mode).toBe('aim');
  const guard = g.patrolGuard.pos;
  expect(Number.isInteger(guard.x)).toBe(false);
  wait(g, 0.2);
  expect(g.patrolGuard.pos).toEqual(guard);
  g.player.pos = pt(2, 2);
  wait(g, 1.3);
  expect(g.patrol.mode).toBe('report');
  expect(g.patrolGuard.pos).toEqual(guard);
  expect(g.patrolGuard.wait).toBeGreaterThan(0);
  wait(g, 3);
  expect(g.patrol.mode).toBe('patrol');
  expect(g.patrolGuard.pos).toEqual(pt(2, 3));
  expect(g.vision.seen).toBe(1);
});

it('exits on a backdrop tap and carries out an object tap directly from the locker', () => {
  const g = mission();
  g.player.pos = pt(1, 4);
  g.actions.interact('locker');
  g.player.go(pt(-2, -2));
  expect(g.player.hidden).toBe(false);
  expect(g.player.route).toHaveLength(0);
  g.actions.interact('locker');
  g.actions.interact('radio');
  expect(g.player.hidden).toBe(false);
  wait(g, 1.2);
  expect(g.props.radioAt).toBeGreaterThan(g.time);
});

it('can cancel a planned locker exit on pause', () => {
  const g = mission();
  g.player.pos = pt(1, 4);
  g.actions.interact('locker');
  g.player.go(pt(1, 6), true);
  expect(g.player.hidden).toBe(true);
  g.player.stop();
  wait(g, 0.2);
  expect(g.player.hidden).toBe(true);
  g.actions.interact('radio', true);
  expect(g.player.hidden).toBe(true);
  wait(g, 1.2);
  expect(g.player.hidden).toBe(false);
  expect(g.props.radioAt).toBeGreaterThan(g.time);
});

it('ignores right swipes, pushes left from a distance and avoids standing in the way', () => {
  const g = mission();
  g.patrolGuard.pos = pt(1, 2);
  g.patrolGuard.wait = 10;
  g.player.pos = pt(4, 5);
  g.actions.interact('cart', false, -1);
  expect(g.player.route.at(-1)).not.toEqual(pt(4, 5));
  wait(g, 1.2);
  expect(g.props.cart).toEqual(pt(4, 5));
  expect(g.player.pos).not.toEqual(g.props.cart);
  expect(g.patrol.mode).toBe('patrol');
  g.actions.interact('cart', false, 1);
  expect(g.player.queued).toBeUndefined();
  expect(g.player.route).toHaveLength(0);
  wait(g, 1.3);
  expect(g.props.cart).toEqual(pt(4, 5));
});

it('marks only cover provided by the cart and attracts the guard to the new position', () => {
  const g = mission();
  g.patrolGuard.heading = 0;
  g.player.pos = pt(5, 6);
  expect(g.vision.coveredByCart(pt(6, 6))).toBe(true);
  expect(g.vision.coveredByCart(pt(4, 6))).toBe(false);
  g.actions.interact('cart', false, -1);
  expect(g.vision.coveredByCart(pt(6, 6))).toBe(false);
  expect(g.vision.coveredByCart(pt(4, 6))).toBe(true);
  expect(g.patrol.mode).toBe('investigate');
  expect(g.patrol.target).toEqual(pt(4, 5));
  expect(g.events.audio).toContain('cart');
  g.player.go(pt(1, 6));
  wait(g, 1.2);
  expect(g.patrol.mode).toBe('inspect');
  expect(g.patrol.busy).toBe(true);
  expect(g.patrolGuard.pos).toEqual(pt(4, 4));
  wait(g, 4);
  expect(g.patrol.mode).toBe('patrol');
});

it('opens a clean escape window by diverting the guard to the right rail', () => {
  function attempt(push: boolean) {
    const g = mission();
    g.vault.hasCard = g.bay.cabinet.empty = true;
    const arrive = () => {
      for (let i = 0; i < 600 && g.player.route.length && !g.outcome; i++) g.tick(1 / 60);
    };
    wait(g, 21);
    service(g);
    wait(g, 3.6);
    if (push) g.actions.interact('cart', false, -1);
    else g.player.go(pt(5, 6));
    arrive();
    wait(g, 1.5);
    walk(g, 1, 6);
    if (push) expect(g.patrol.mode).toBe('inspect');
    for (const id of ['door', 'case', 'exit', 'door', 'lift'] as const) {
      // Let the patrol pass the door before carrying the case out.
      wait(g, id === 'exit' ? 1.8 : 0.32);
      if (id === 'exit') g.player.go(pt(2, 3));
      else g.actions.interact(id);
      arrive();
    }
    if (g.lift.departing) wait(g, 1.5);
    return g;
  }
  const clean = attempt(true);
  expect(clean.vision.seen).toBe(0);
  expect(clean.outcome).toBe('won');
  expect(attempt(false).outcome).toBe('lost');
});

it('distinguishes a close face-to-face crossing from passing before the guard turns', () => {
  function cross(start: number) {
    const g = mission();
    wait(g, start);
    g.player.pos = pt(4, 2);
    expect(g.player.go(pt(6, 2))).toBe(true);
    let peak = 0;
    for (let frame = 0; frame < 110; frame++) {
      g.tick(1 / 60);
      peak = Math.max(peak, g.patrolGuard.suspicion);
    }
    return { g, peak };
  }
  // The guard turns north from (5, 4) and meets Ren in the aisle by the console.
  const close = cross(13.5);
  expect(close.g.vision.seen).toBe(1);
  const early = cross(13);
  expect(early.peak).toBeGreaterThan(0);
  expect(early.g.vision.seen).toBe(0);
  expect(early.g.player.pos).toEqual(pt(6, 2));
});

it('stops a quiet approach to the occupied square, but a path through the guard still makes contact', () => {
  const g = mission();
  wait(g, 17);
  expect(g.patrolGuard.pos).toEqual(pt(5, 1));
  g.player.pos = pt(5, 3);
  walk(g, 5, 1);
  expect(g.player.pos).toEqual(pt(5, 2));
  expect(g.theft.canSteal).toBe(true);
  g.patrolGuard.pos = pt(5, 2);
  g.player.pos = pt(5, 4);
  expect(g.player.go(pt(5, 1))).toBe(true);
  wait(g, 0.68);
  expect(dist(g.patrolGuard.pos, g.player.pos)).toBeCloseTo(0.68, 2);
  expect(g.vision.sees(g.player.pos)).toBe(false);
  expect(g.patrolGuard.suspicion).toBe(0);
  expect(g.patrol.mode).toBe('patrol');
  wait(g, 0.1);
  expect(g.outcome).toBe('lost');
  expect(g.aim.fired).toBeUndefined();
  expect(g.reason).toContain('вплотную');
});

it('hears normal footsteps behind the guard without granting rear vision', () => {
  const g = mission();
  wait(g, 17);
  expect(g.patrolGuard.pos).toEqual(pt(5, 1));
  g.player.quiet = false;
  g.player.pos = pt(5, 3);
  walk(g, 5, 2);
  expect(g.patrol.mode).toBe('investigate');
  expect(g.patrolGuard.visible).toBe(false);
  expect(g.patrol.target).toEqual(pt(5, 2));
});

it.each([true, false])(
  'recognizes a direct approach but keeps the cone edge unchanged with power=%s',
  (power) => {
    const g = mission();
    g.props.power = power;
    g.patrolGuard.pos = pt(6, 2);
    g.patrolGuard.heading = Math.PI / 2;
    g.patrol.assign('checkExit', pt(7, 2), 2);
    const normal = g.vision.recognitionTime;
    const edge = g.vision.spread * 0.9;
    g.player.pos = pt(6 + Math.cos(edge) * 0.9, 2 - Math.sin(edge) * 0.9);
    wait(g, 0.3);
    expect(g.patrolGuard.visible).toBe(true);
    expect(g.patrolGuard.suspicion).toBeCloseTo(0.3 / normal);
    g.player.pos = pt(7, 2);
    wait(g, 0.17);
    expect(g.patrol.mode).toBe('aim');
  },
);

it('cannot grab Ren through a closed shutter even inside contact distance', () => {
  const door = mission();
  door.patrolGuard.pos = pt(2, 2.75);
  door.patrolGuard.heading = Math.PI;
  door.player.pos = pt(2, 2.25);
  door.tick(1 / 60);
  expect(door.patrolGuard.visible).toBe(false);
  expect(door.vision.seen).toBe(0);
});

it('can cross the edge of the patrol cone without slowing the scene or triggering an alarm', () => {
  const g = mission();
  g.player.quiet = false;
  g.advanceFrame(1.2);
  g.player.go(pt(1, 6));
  let crossed = false;
  for (let frame = 0; frame < 130; frame++) {
    g.advanceFrame(1 / 60);
    if (g.vision.danger && g.patrolGuard.suspicion > 0) crossed = true;
  }
  expect(crossed).toBe(true);
  expect(g.time).toBeCloseTo(1.2 + 130 / 60);
  expect(g.player.pos).toEqual(pt(1, 6));
  expect(g.vision.danger).toBe(false);
  expect(g.vision.seen).toBe(0);
});

it('keeps the normal clock under fire and shoots an exposed runner', () => {
  const g = watchingLift();
  g.player.quiet = false;
  g.player.go(pt(2, 3));
  g.advanceFrame(0.6);
  expect(g.patrol.mode).toBe('aim');
  const { time, aim: { shot } } = g;
  g.advanceFrame(0.2);
  expect(g.time - time).toBeCloseTo(0.2);
  expect(shot - g.aim.shot).toBeCloseTo(0.2);
  g.advanceFrame(0.6);
  expect(g.outcome).toBe('lost');
  expect(g.vision.seen).toBe(1);
});

it('spends Last Chance only at full recognition, keeps the route and loses the next lock normally', () => {
  const g = watchingLift(['chance']);
  g.player.quiet = false;
  g.actions.interact('light');
  g.advanceFrame(0.31);
  expect(g.patrolGuard.suspicion).toBeGreaterThan(0);
  expect(g.equipment.chanceReady).toBe(true);
  expect(g.equipment.activate('chance')).toBe(false);
  g.advanceFrame(0.29);
  expect(g.player.queued?.id).toBe('light');
  expect(g.equipment.chanceReady).toBe(false);
  expect(g.equipment.cloakLeft).toBeGreaterThan(0);
  expect(g.patrol.mode).toBe('investigate');
  expect(g.vision.seen).toBe(0);
  expect(g.events.audio).not.toContain('alarm');
  expect(g.events.used.has('Последний шанс')).toBe(true);
  expect(g.vision.danger).toBe(false);
  const target = g.patrol.target;
  const left = g.equipment.cloakLeft;
  g.player.go(pt(6, 7));
  g.advanceFrame(left - 0.01);
  expect(g.patrol.target).toEqual(target);
  expect(g.vision.danger).toBe(false);
  expect(g.equipment.cloakLeft).toBeCloseTo(0.01);
  // Return to the open aisle within clear sight of the guard.
  g.player.stop();
  g.player.pos = pt(6, 6);
  g.patrolGuard.pos = pt(6, 4);
  g.patrolGuard.heading = 0;
  g.patrol.assign('investigate', g.player.pos, 3);
  g.advanceFrame(0.42);
  expect(g.patrol.mode).toBe('aim');
  expect(g.vision.seen).toBe(1);
  expect(g.equipment.cloakLeft).toBe(0);
  g.advanceFrame(0.8);
  expect(g.outcome).toBe('lost');
  expect(mission(g.loadout).equipment.chanceReady).toBe(true);
});
it('keeps armor for a real shot and preserves noise while cloaked', () => {
  const g = watchingLift(['chance'], true);
  g.player.pos = pt(6, 5);
  g.patrolGuard.suspicion = 0.999;
  g.advanceFrame(1 / 60);
  expect(g.equipment.cloakLeft / 0.75).toBeCloseTo(1.2);
  expect(g.equipment.armor).toBe(true);
  expect(g.events.noise(pt(5, 4), 5)).toBe(true);
  expect(g.patrol.target).toEqual(pt(5, 4));
  g.patrolGuard.pos = pt(6, 4);
  g.patrolGuard.heading = 0;
  g.patrol.assign('investigate', g.player.pos, 4);
  g.advanceFrame(2.4);
  expect(g.equipment.armor).toBe(false);
  expect(g.outcome).toBe('');
  expect(g.equipment.chanceReady).toBe(false);
});
it('cancels the queued action when the player taps back toward cover under fire', () => {
  const g = watchingLift();
  g.player.quiet = false;
  g.actions.interact('light');
  g.advanceFrame(0.31);
  expect(g.vision.danger).toBe(true);
  expect(g.vision.seen).toBe(0);
  g.advanceFrame(0.29);
  expect(g.patrol.mode).toBe('aim');
  expect(g.player.queued?.id).toBe('light');
  const before = g.player.pos;
  g.player.toggleQuiet();
  expect(g.player.go(pt(6, 7))).toBe(true);
  expect(g.player.pos).toEqual(before);
  expect(g.player.queued).toBeUndefined();
  expect(g.player.focus).toBeUndefined();
  g.advanceFrame(1.2);
  expect(g.player.pos.y).toBeGreaterThan(before.y);
  expect(g.player.pos).toEqual(pt(6, 7));

  expect(g.vision.seen).toBe(1);
  expect(g.patrol.mode).toBe('report');
  expect(g.props.power).toBe(true);
});

it('turns back on an ordinary floor tap without completing the dangerous step', () => {
  const g = watchingLift();
  g.props.cart = pt(3, 5);
  g.player.go(pt(2, 3));
  wait(g, 0.42);
  const y = g.player.pos.y;
  expect(g.vision.danger).toBe(true);
  g.player.go(pt(6, 7));
  wait(g, 0.05);
  expect(g.player.pos.y).toBeGreaterThan(y);
  expect(g.player.route).toEqual([pt(6, 7)]);
});

function railRun(start: number) {
  const g = mission();
  approachHatch(g);
  service(g);
  expect(g.vault.doorLocked).toBe(true);
  wait(g, start);
  const tap = (id: Item) => {
    g.actions.interact(id);
    for (let i = 0; i < 600 && g.player.route.length && !g.outcome; i++) g.tick(1 / 60);
    wait(g, 0.3);
  };
  tap('tunnel');
  expect(g.player.pos).toEqual(pt(8, 2));
  tap('rail');
  expect(g.player.pos).toEqual(pt(3, 1));
  tap('case');
  expect(g.cargo.carried).toBe(true);
  tap('rail');
  expect(g.player.pos).toEqual(pt(4, 1));
  expect(g.events.used.has('Бросок К-17')).toBe(true);
  expect(g.cargo.carried).toBe(true);
  tap('tunnel');
  if (!g.outcome) {
    expect(g.player.pos).toEqual(pt(8, 4));
    tap('lift');
    if (g.lift.departing) wait(g, 1.5);
  }
  return g;
}
it('makes the loaded return risky but still allows a timed round trip with the shutter closed', () => {
  // The later crossing meets the returning patrol on the loaded leg.
  expect(railRun(20).outcome).toBe('lost');
  const g = railRun(14.5);
  expect(g.outcome).toBe('won');
  expect(g.vision.seen).toBe(0);
  expect(g.vault.open).toBe(false);
});
it('leaves one case on the floor, out of reach across a closed shutter or railing', () => {
  const g = mission(['magnet']);
  g.player.pos = pt(1, -1);
  expect(g.actions.use('case')).toBe(true);
  g.player.pos = pt(2, 2);
  expect(g.cargo.drop()).toBe(true);
  expect(g.cargo.drop()).toBe(false);
  g.player.pos = pt(2, 3);
  expect(g.targets.at('case')).toEqual(pt(2, 2));
  expect(g.actions.use('case')).toBe(false);
  expect(g.actions.use('case', true)).toBe(false);
  g.vault.open = true;
  expect(g.actions.use('case')).toBe(true);
  g.player.pos = pt(3, 1);
  g.cargo.drop();
  g.player.pos = pt(4, 1);
  expect(g.actions.use('case')).toBe(false);
  expect(g.actions.use('case', true)).toBe(true);
  expect(g.cargo.canPickUp).toBe(false);
});
it('lets Ren stop after throwing and leaves a retrievable case after the impact', () => {
  const g = mission(['magnet']);
  g.player.pos = pt(3, 1);
  g.cargo.parcel = { kind: 'ren' };
  g.actions.interact('rail');
  wait(g, 0.42);
  expect(g.cargo.parcel.kind).toBe('flight');
  expect(g.events.pulse).toBeUndefined();
  expect(g.cargo.canPickUp).toBe(false);
  expect(g.passages.beforeVault).toBe(true);
  g.player.stop();
  wait(g, 0.42);
  expect(g.player.pos).toEqual(pt(3, 1));
  expect(g.events.pulse).toMatchObject({ p: pt(4, 1), r: 5 });
  expect(g.cargo.parcel).toEqual({ kind: 'floor', p: pt(4, 1) });
  expect(g.actions.use('case', true)).toBe(true);
  wait(g, 0.9);
  expect(g.player.pos).toEqual(pt(3, 1));
  expect(g.cargo.carried).toBe(true);
});
it('resumes a stopped throw on a case tap, picking it up only after landing', () => {
  const g = mission();
  g.player.pos = pt(3, 1);
  g.cargo.parcel = { kind: 'ren' };
  g.patrolGuard.pos = pt(1, 7);
  g.patrolGuard.wait = 10;
  g.actions.interact('rail');
  wait(g, 1);
  g.player.stop();
  expect(g.cargo.acrossRail).toBe(true);
  g.actions.interact('case');
  wait(g, 0.5);
  expect(g.cargo.carried).toBe(false);
  wait(g, 0.4);
  expect(g.player.pos).toEqual(pt(4, 1));
  expect(g.cargo.carried).toBe(true);
});
it('keeps both ends open but forces walkers and sight lines around the loaded rack', () => {
  const g = mission();
  const near = pt(8, 4),
    far = pt(8, 2);
  expect(fixed.tunnel).toEqual(pt(8, 3));
  expect(clear(g, near) && clear(g, far)).toBe(true);
  for (const x of [7, 8]) {
    expect(clear(g, pt(x, 3))).toBe(false);
    for (const quiet of [false, true]) {
      g.player.quiet = quiet;
      expect(ray(g, pt(x, 2), pt(x, 4), undefined, true)).toBe(false);
    }
  }
  g.player.pos = near;
  expect(g.player.go(far)).toBe(true);
  expect(g.player.route).toHaveLength(6);
  expect(g.player.route).toContainEqual(pt(6, 3));
  expect(g.player.queued).toBeUndefined();
  expect(g.passages.transit).toBeUndefined();
});
it.each([2, 4])('chooses the nearer end at y=%i and can reverse towards a floor or fixture', (y) => {
  for (const target of ['floor', 'light', 'tunnel'] as const) {
    const g = mission();
    g.patrolGuard.pos = pt(1, 2);
    g.patrolGuard.wait = 10;
    g.player.pos = y === 2 ? pt(7, 2) : pt(8, 5);
    g.actions.interact('tunnel');
    expect(g.player.route).toEqual([pt(8, y)]);
    wait(g, 0.65);
    g.passages.holdTunnel();
    wait(g, 1);
    expect(g.passages.waitingInside).toBe(true);
    if (target === 'floor') g.player.go(pt(8, 5));
    else g.actions.interact(target);
    expect(g.passages.waitingInside).toBe(false);
    expect(g.player.route[0]).toEqual(pt(8, target === 'floor' ? 4 : target === 'light' ? 2 : 6 - y));
  }
});
it.each([false, true])('only alerts a nearby guard to scraping metal with cargo=%s', (loaded) => {
  const g = mission();
  g.player.pos = pt(8, 2);
  g.patrolGuard.pos = pt(6, 4);
  g.patrolGuard.wait = 10;
  if (loaded) g.cargo.parcel = { kind: 'ren' };
  g.actions.interact('tunnel');
  wait(g, 0.65);
  expect(g.cargo.carried).toBe(loaded);
  expect(g.events.audio.includes('scrape')).toBe(loaded);
  if (loaded) {
    expect(g.patrol.mode).toBe('investigate');
    expect(g.patrol.target).toEqual(fixed.tunnel);
    expect(g.passages.progress).toBeLessThan(0.25);
  } else {
    expect(g.patrol.mode).toBe('patrol');
    expect(g.events.pulse).toBeUndefined();
    expect(g.passages.progress).toBeGreaterThan(0.4);
  }
});
it.each([0, 1.25])('cuts off a witnessed rush to the breaker after a %s delay', (delay) => {
  const g = mission();
  g.player.quiet = false;
  wait(g, delay);
  g.actions.interact('tunnel');
  wait(g, 1.6);
  // The longer approach exposes Ren before he enters the rack.
  const before = 1;
  expect(g.vision.seen).toBe(before);
  expect(g.patrol.mode).toBe('checkExit');
  expect(g.patrol.target).toEqual(pt(8, 2));
  expect(g.aim.shot).toBe(0);
  expect(g.passages.transit?.id).toBe('tunnel');
  g.actions.interact('light');
  wait(g, .7);
  expect(g.patrolGuard.visible).toBe(false);
  wait(g, .55);
  expect(g.patrolGuard.pos.y).toBe(2);
  expect(g.patrolGuard.pos.x).toBeGreaterThan(6);
  expect(g.vision.sees(pt(8, 2))).toBe(true);
  expect(g.patrolGuard.visible).toBe(true);
  expect(g.vision.seen).toBe(before);
  wait(g, 2);
  expect(g.vision.seen).toBe(before + 1);
  expect(g.outcome).toBe('lost');
});
it.each([true, false])('allows a feint or waiting out the exit check (reverse=%s)', (reverse) => {
  const g = mission();
  g.player.quiet = false;
  g.actions.interact('tunnel');
  wait(g, 1.5);
  g.passages.holdTunnel();
  wait(g, 1);
  expect(g.passages.waitingInside).toBe(true);
  expect(g.patrol.mode).toBe('checkExit');
  if (!reverse) {
    wait(g, 4);
    expect(g.patrol.mode).toBe('patrol');
    expect(g.vision.sees(pt(8, 2))).toBe(false);
  }
  expect(g.passages.leaveTunnel(reverse)).toBe(true);
  wait(g, 1.4);
  expect(g.player.pos).toEqual(pt(8, reverse ? 4 : 2));
  if (reverse) expect(g.patrol.target).toEqual(pt(8, 2));
  expect(g.vision.seen).toBe(1);
  expect(g.outcome).toBe('');
});
it('checks the lift side when entry from the breaker was visible', () => {
  const g = mission();
  g.player.pos = pt(8, 2);
  g.patrolGuard.pos = pt(6, 2);
  g.patrolGuard.heading = Math.PI / 2;
  g.patrol.assign('search', g.patrolGuard.pos, 5);
  g.actions.interact('tunnel');
  g.passages.holdTunnel();
  wait(g, 2);
  expect(g.passages.waitingInside).toBe(true);
  expect(g.patrol.mode).toBe('checkExit');
  expect(g.patrolGuard.pos).toEqual(pt(7, 4));
  expect(g.vision.sees(pt(8, 4))).toBe(true);
  expect(g.patrolGuard.visible).toBe(false);
  expect(g.events.noise(pt(4, 5), 4)).toBe(true);
  expect(g.patrol.mode).toBe('investigate');
});
it('still rewards a quiet approach while the patrol turns away', () => {
  const g = mission();
  wait(g, 3);
  g.actions.interact('tunnel');
  wait(g, 2.8);
  expect(g.passages.transit?.id).toBe('tunnel');
  expect(g.patrol.mode).toBe('patrol');
  g.actions.interact('light');
  wait(g, 3.2);
  expect(g.props.power).toBe(false);
  expect(g.vision.seen).toBe(0);
  expect(g.outcome).toBe('');
});
it('can hide under the rack in real time, then turn around with the noisy load', () => {
  const g = mission();
  g.player.pos = pt(8, 4);
  g.cargo.parcel = { kind: 'ren' };
  g.actions.interact('tunnel');
  wait(g, 0.3);
  g.passages.holdTunnel();
  wait(g, 1.5);
  expect(g.passages.waitingInside).toBe(true);
  expect(g.events.pulse).toMatchObject({ p: fixed.tunnel, r: 2.8 });
  const progress = g.passages.progress,
    guard = g.patrolGuard.pos;
  wait(g, 5);
  expect(g.passages.progress).toBe(progress);
  expect(g.patrolGuard.pos).not.toEqual(guard);
  expect(g.vision.seen).toBe(0);
  expect(g.cargo.drop()).toBe(false);
  expect(g.passages.leaveTunnel(true)).toBe(true);
  wait(g, 1.7);
  expect(g.player.pos).toEqual(pt(8, 4));
  expect(g.cargo.carried).toBe(true);
  expect(g.events.pulse?.p).toEqual(g.player.pos);
});
it('stays under the rack if the far end is occupied', () => {
  const g = mission();
  g.player.pos = pt(8, 4);
  g.patrolGuard.pos = pt(8, 2);
  g.patrolGuard.wait = 10;
  g.actions.interact('tunnel');
  wait(g, 2);
  expect(g.passages.waitingInside).toBe(true);
  expect(g.passages.leaveTunnel()).toBe(false);
  expect(g.passages.leaveTunnel(true)).toBe(true);
  wait(g, 1.6);
  expect(g.player.pos).toEqual(pt(8, 4));
});
it('discovers a stolen 09 only at the next closed-door check and starts one lockdown', () => {
  const g = stealAtDoor();
  // Stay out of sight while the guard finishes this visit and goes around.
  g.player.pos = pt(6, 7);
  g.player.hidden = true;
  wait(g, .7);
  expect(g.patrolGuard.pos).toEqual(pt(2, 3));
  expect(g.security.alarm).toBe(false);
  wait(g, 3);
  expect(g.patrolGuard.pos).not.toEqual(pt(2, 3));
  expect(g.security.alarm).toBe(false);
  forecastPatrol(g);
  expect(g.security.alarm).toBe(false);
  for (let i = 0; i < 60 * 60 && !g.security.alarm; i++) g.tick(1 / 60);
  expect(g.patrolGuard.pos).toEqual(pt(2, 3));
  expect(g.vault.open).toBe(false);
  expect(g.security.passAlarm).toBe(true);
  expect(g.security.alarm).toBe(true);
  expect(g.security.reportingMissingPass).toBe(true);
  expect(g.patrol.mode).toBe('respond');
  expect(g.security.lockdownLeft).toBeCloseTo(8 * pace);
  expect(g.events.audio.filter(sound => sound === 'siren')).toHaveLength(1);
  wait(g, 2.1 * pace);
  expect(g.security.reportingMissingPass).toBe(false);
  expect(g.security.lockdownLeft).toBeCloseTo(5.9 * pace, 1);
  wait(g, 6 * pace);
  expect(g.outcome).toBe('lost');
});

it('checks the closed reader with the original pass when Ren has the spare', () => {
  const g = mission();
  g.vault.hasCard = g.bay.cabinet.empty = true;
  for (let i = 0; i < 600 && !g.vault.open; i++) g.tick(1 / 60);
  expect(g.reader.cardCheck).toBe(1);
  expect(g.vault.open).toBe(true);
  expect(g.security.sensorsArmed).toBe(false);
  wait(g, 2);
  expect(g.vault.open).toBe(false);
  expect(g.security.alarm).toBe(false);
  expect(g.security.sensorsArmed).toBe(true);
});

it.each([true, false])('walks into an open vault without checking a badge or sealing the door, spare=%s', spare => {
  const g = mission();
  g.vault.hasCard = true;
  g.bay.cabinet.empty = spare;
  g.player.pos = pt(2, 3);
  expect(g.actions.use('door')).toBe(true);
  g.player.pos = pt(6, 7);
  expect(g.security.sensorsArmed).toBe(false);
  wait(g, 2);
  expect(g.patrol.mode).toBe('patrol');
  wait(g, 3.4);
  expect(g.patrol.mode).toBe('checkDoor');
  expect(g.patrolGuard.pos).toEqual(pt(2, 1));
  expect(g.vault.open).toBe(true);
  for (let n = 0; n < 8 * 60; n++) {
    g.tick(1 / 60);
    expect(g.patrol.mode).not.toBe('seal');
    expect(g.vault.open).toBe(true);
    expect(g.security.alarm).toBe(false);
  }
  expect(g.patrol.mode).toBe('patrol');
  expect(g.security.sensorsArmed).toBe(false);
});
it('physically returns visible cargo, unlocks the vault and seals it behind the guard', () => {
  const g = watchingLift(['magnet']);
  g.cargo.parcel = { kind: 'floor', p: pt(4, 6) };
  wait(g, 1.6);
  expect(g.patrol.mode).toBe('recover');
  expect(g.patrolGuard.pos).toEqual(pt(4, 6));
  expect(g.cargo.canPickUp).toBe(true);
  forecastPatrol(g);
  expect(g.vault.open).toBe(false);
  expect(g.cargo.parcel.kind).toBe('floor');
  wait(g, 1.2);
  expect(g.cargo.parcel.kind).toBe('guard');
  expect(g.targets.at('case')).toEqual(g.patrolGuard.pos);
  expect(g.actions.use('case', true)).toBe(false);
  wait(g, 4);
  expect(g.vault.open).toBe(true);
  expect(g.patrol.mode).toBe('returnCase');
  expect(g.patrol.target).toEqual(pt(1, -1));
  wait(g, 4);
  expect(g.patrol.mode).toBe('seal');
  expect(g.targets.at('case')).toEqual(fixed.case);
  wait(g, 3.5);
  expect(g.vault.open).toBe(false);
  expect(g.targets.at('case')).toEqual(fixed.case);
  expect(g.patrol.mode).toBe('patrol');
});
it('does not track a hidden case or take it after a faster magnetic pickup', () => {
  const g = watchingLift(['magnet']);
  g.cargo.parcel = { kind: 'floor', p: pt(2, 2) };
  wait(g, 1);
  expect(g.patrol.mode).toBe('patrol');
  g.cargo.parcel = { kind: 'floor', p: pt(6, 5) };
  wait(g, 0.2);
  expect(g.patrol.mode).toBe('recover');
  expect(g.actions.use('case', true)).toBe(true);
  wait(g, 4);
  expect(g.cargo.carried).toBe(true);
  expect(g.patrol.mode).not.toBe('returnCase');
});
it('keeps the rack solid for walking, commits a crawl and accepts a follow-up order', () => {
  const g = mission(['blink']);
  g.player.pos = pt(8, 4);
  g.patrolGuard.pos = pt(1, 2);
  g.patrolGuard.wait = 10;
  expect(path(g, g.player.pos, pt(8, 2))?.length).toBeGreaterThan(2);
  g.actions.interact('tunnel');
  wait(g, 0.76);
  expect(g.player.pos.y).toBeCloseTo(3, 0);
  expect(g.equipment.activate('blink')).toBe(false);
  g.player.stop();
  expect(g.player.route).toEqual([pt(8, 2)]);
  g.actions.interact('light');
  expect(g.player.route[0]).toEqual(pt(8, 2));
  wait(g, 3.1);
  expect(g.passages.transit).toBeUndefined();
  expect(g.player.pos).toEqual(pt(7, 1));
  expect(g.props.power).toBe(false);
});
it('checks the landing and makes noise only after clearing the rail', () => {
  const g = mission();
  g.player.pos = pt(4, 1);
  g.patrolGuard.pos = pt(3, 1);
  expect(g.actions.use('rail')).toBe(false);
  g.patrolGuard.pos = pt(5, 1);
  g.patrolGuard.wait = 5;
  g.player.quiet = false;
  g.actions.interact('rail');
  wait(g, 0.4);
  expect(g.events.pulse).toBeUndefined();
  wait(g, 0.5);
  expect(g.events.pulse?.p).toEqual(pt(3, 1));
  expect(g.patrol.mode).toBe('investigate');
  expect(g.patrol.next).toEqual(pt(4, 1));
});
it('keeps one throwable per mission, attracting the guard at impact and never through a wall', () => {
  const g = mission();
  expect(g.equipment.throwBolt(pt(5, 5))).toBe(false);
  expect(g.equipment.throwBolt(pt(6, 4))).toBe(true);
  wait(g, 0.4);
  expect(g.patrol.mode).toBe('patrol');
  expect(g.events.pulse).toBeUndefined();
  wait(g, 0.3);
  expect(g.patrol.mode).toBe('investigate');
  expect(g.patrol.target).toEqual(pt(6, 4));
  expect(g.equipment.throwBolt(pt(6, 5))).toBe(false);
  expect(g.events.audio.filter((s) => s === 'coin')).toHaveLength(1);
  const outside = mission();
  outside.player.pos = pt(2, 3);
  expect(outside.equipment.throwBolt(pt(2, 2))).toBe(false);
});

it('keeps the first order on the moving deck and starts the clock at docking', () => {
  const g = new Game(['blink'], false);
  expect(g.lift.platformHeight).toBeCloseTo(-liftDrop);
  g.lift.board();
  g.actions.interact('radio');
  g.advanceFrame(0.85 * pace);
  expect(g.player.pos).toEqual(pt(6, 7));
  expect(g.time).toBe(0);
  expect(g.equipment.canThrow).toBe(false);
  expect(g.lift.platformHeight).toBeGreaterThan(-2);
  expect(g.lift.platformHeight).toBeLessThan(-0.5);
  expect(g.player.queued?.id).toBe('radio');
  g.advanceFrame(0.94 * pace);
  expect(g.lift.platformHeight).toBe(0);
  expect(g.events.audio.filter((a) => a === 'impact')).toHaveLength(1);
  expect(g.time).toBeGreaterThan(0);
  expect(g.time).toBeLessThan(0.1);
  expect(g.player.pos.x).toBeLessThan(6);
});
it('keeps the vault behind the shutter and the new aisles separate from the lift', () => {
  const g = mission();
  for (const cell of [pt(8, 5), pt(5, 8), pt(9, 5), pt(5, 9)]) {
    expect(clear(g, cell)).toBe(true);
    expect(g.targets.near('lift', cell)).toBe(false);
  }
  expect(clear(g, pt(8, 3))).toBe(false);
  expect(clear(g, pt(-1, 1))).toBe(true);
  expect(path(g, pt(8, 8), pt(-1, -2))).toBeUndefined();
  g.vault.open = true;
  const route = path(g, pt(8, 8), pt(-1, -2))!;
  expect(route).toContainEqual(pt(2, 2));
  expect(route.at(-1)).toEqual(pt(-1, -2));
  expect(ray(g, pt(4, 1), pt(3, -2))).toBe(false);
  expect(ray(g, pt(4, 1), fixed.case, fixed.case)).toBe(false);
});

it('descends with the case, locks orders and counts the win only at the lower stop', () => {
  const g = mission(['blink', 'optic']);
  g.cargo.parcel = { kind: 'ren' };
  const start = g.player.pos;
  const time = g.time;
  expect(g.actions.use('lift')).toBe(true);
  expect(g.lift.departing).toBe(true);
  expect(g.outcome).toBe('');
  g.advanceFrame(0.9 * pace);
  expect(g.lift.platformHeight).toBeLessThan(-1);
  expect(g.lift.platformHeight).toBeGreaterThan(-3);
  expect(g.outcome).toBe('');
  expect(g.cargo.drop()).toBe(false);
  expect(g.equipment.canThrow).toBe(false);
  expect(g.player.go(pt(6, 5))).toBe(false);
  expect(g.equipment.activate('optic')).toBe(false);
  expect(g.equipment.blink(pt(7, 7))).toBe(false);
  g.actions.interact('radio');
  expect(g.player.route).toHaveLength(0);
  expect(g.actions.use('lift')).toBe(false);
  g.advanceFrame(0.9 * pace);
  expect(g.lift.platformHeight).toBeCloseTo(-liftDrop);
  expect(g.outcome).toBe('');
  g.advanceFrame(0.24 * pace);
  expect(g.outcome).toBe('won');
  expect(g.player.pos).toEqual(start);
  expect(g.time).toBe(time);
  expect(g.cargo.carried).toBe(true);
  expect(g.events.audio.filter((s) => s === 'impact')).toHaveLength(1);
});

it('trips before pickup, even in the dark, and sends the guard through the locked shutter', () => {
  const g = mission();
  g.props.power = false;
  g.player.pos = pt(2, -1);
  g.actions.interact('case');
  wait(g, 0.5);
  expect(g.security.alarm).toBe(true);
  expect(g.cargo.carried).toBe(false);
  expect(g.events.audio).toContain('siren');
  expect(g.patrol.mode).toBe('respond');
  expect(g.events.noise(pt(4, 3), 10)).toBe(false);
  const initial = g.patrolGuard.pos;
  wait(g, 0.45);
  expect(dist(initial, g.patrolGuard.pos)).toBeGreaterThan(1.35);
  expect(dist(g.patrolGuard.pos, fixed.door)).toBeLessThan(dist(initial, fixed.door));
  wait(g, 1.1);
  expect(g.vault.open).toBe(true);
  expect(g.props.canService).toBe(false);
  wait(g, 4);
  expect(g.outcome).toBe('lost');
  expect(g.time).toBeLessThan(8 * pace);
});

it('detects a blink inside the perimeter and prevents extraction even after contact breaks', () => {
  const g = mission(['blink', 'chance']);
  g.player.pos = pt(2, -1);
  expect(g.equipment.blink(pt(1, -1))).toBe(true);
  expect(g.security.alarm).toBe(true);
  g.player.pos = pt(6, 7);
  g.cargo.parcel = { kind: 'ren' };
  expect(g.actions.use('lift')).toBe(false);
  expect(g.lift.departing).toBe(false);
  wait(g, 9 * pace);
  expect(g.outcome).toBe('lost');
});

it('hides the relay room until crossing, isolates both floors and requires cutting the cable', () => {
  const g = mission(mods);
  expect(g.ventilation.inside).toBe(false);
  expect(clear(g, fixed.service)).toBe(false);
  g.actions.interact('service');
  expect(g.player.route).toHaveLength(0);
  expect(g.props.canService).toBe(false);
  moveBarrel(g);
  expect(clear(g, fixed.service)).toBe(true);
  expect(clear(g, pt(1, 8))).toBe(false);
  expect(clear(g, pt(-2, -2))).toBe(false);
  expect(g.actions.use('service', true)).toBe(false);
  g.actions.interact('service');
  wait(g, 0.82);
  expect(g.passages.transit?.id).toBe('service');
  expect(g.ventilation.inside).toBe(false);
  expect(g.player.go(pt(4, 4))).toBe(false);
  arriveAtRelay(g);
  expect(g.ventilation.inside).toBe(true);
  const guard = g.patrolGuard.pos,
    trail = g.player.trail.slice();
  expect(g.player.go(pt(6, 5))).toBe(false);
  expect(g.equipment.canThrow).toBe(false);
  expect(g.equipment.activate('blink')).toBe(false);
  expect(g.actions.use('light')).toBe(false);
  g.actions.interact('door');
  expect(g.player.queued).toBeUndefined();
  g.ventilation.operate('wires');
  wait(g, 0.3);
  g.player.stop();
  arriveAtRelay(g);
  expect(g.security.circuit).toBe('armed');
  walk(g, relay.wires.x, relay.wires.y);
  wait(g, 3);
  expect(g.security.circuit).toBe('armed');
  expect(g.patrolGuard.pos).not.toEqual(guard);
  expect(g.vision.seen).toBe(0);
  expect(g.player.trail).toEqual(trail);
  g.security.diagnosticLeft = 4 * pace;
  g.ventilation.operate('wires');
  wait(g, 1);
  expect(g.security.diagnosticLeft).toBe(0);
  expect(g.security.state).toBe('off');
  expect(g.ventilation.inside).toBe(true);
  g.ventilation.operate('exit');
  arriveAtRelay(g);
  expect(g.ventilation.inside).toBe(false);
  expect(g.player.pos).toEqual(fixed.service);
  expect(g.props.canService).toBe(false);
});
it('can discover B1 at the receiving stack, cross the real span and dislodge the drum from below', () => {
  const g = new Game();
  g.startBayPractice();
  g.player.quiet = true;
  wait(g, 7);
  walk(g, -1, 1);
  expect(g.ventilation.ductKnown).toBe(false);
  walk(g, duct.bay.x, duct.bay.y);
  expect(g.ventilation.ductKnown).toBe(true);
  expect(g.ventilation.inside).toBe(false);
  g.ventilation.operate('duct');
  arriveAtRelay(g);
  expect(g.ventilation.inside).toBe(true);
  expect(g.player.pos).toEqual(pt(duct.bay.x + receivingOrigin.x, duct.bay.y + receivingOrigin.y));
  expect(dist(g.player.pos, fixed.service)).toBe(14);
  expect(ventilation.route(g.player.pos, fixed.service)).toHaveLength(24);
  expect(ventilation.open(pt(2, 1))).toBe(false);
  expect(g.player.go(fixed.service)).toBe(true);
  expect(g.player.route).toHaveLength(24);
  wait(g, 1.6);
  g.player.stop();
  arriveAtRelay(g);
  const mid = g.player.pos;
  wait(g, .7);
  expect(g.player.pos).toEqual(mid);
  expect(g.player.pos.y).toBeGreaterThan(relay.duct.y);
  expect(g.player.pos.y).toBeLessThan(relay.wires.y);
  const previous = ventilation.route(mid, relay.duct)![0];
  walk(g, previous.x, previous.y);
  expect(g.player.pos).toEqual(previous);
  walk(g, relay.exit.x, relay.exit.y);
  expect(g.security.circuit).toBe('armed');
  expect(g.hatch.hatchOpen).toBe(false);
  g.ventilation.operate('exit');
  arriveAtRelay(g);
  expect(g.props.barrel).toEqual(pt(1, 8));
  expect(g.ventilation.inside).toBe(true);
  expect(g.events.audio).toContain('scrape');
  g.ventilation.operate('exit');
  arriveAtRelay(g);
  expect(g.player.pos).toEqual(fixed.service);
  expect(g.ventilation.inside || g.door10.inside).toBe(false);
  expect(g.security.circuit).toBe('armed');
});

it('explores B1 side branches independently of the laser cable and primes only the next bay exit', () => {
  const g = new Game();
  g.started = g.ventilation.inside = true;
  g.player.pos = relay.exit;
  const useStation = (action: 'tools'|'monitor'|'valve'|'duct') => {
    g.ventilation.operate(action);
    arriveAtRelay(g);
  };
  useStation('tools');
  expect(g.player.pos).toEqual(relay.tools);
  expect(g.equipment.boltsLeft).toBe(2);
  useStation('tools');
  expect(g.equipment.boltsLeft).toBe(2);
  useStation('monitor');
  expect(g.player.pos).toEqual(relay.monitor);
  expect(g.devices.monitorOn).toBe(true);
  useStation('valve');
  expect(g.player.pos).toEqual(relay.valve);
  expect(g.devices.steamPrimed).toBe(true);
  wait(g, 9);
  expect(g.bay.steamLeft).toBe(0);
  useStation('duct');
  expect(g.door10.inside).toBe(true);
  expect(g.bay.steamLeft).toBeCloseTo(8);
  expect(g.devices.steamPrimed).toBe(false);
  expect(g.security.circuit).toBe('armed');
  expect(g.door10.hasTen).toBe(false);
});

function returnWithSpareViaDuct() {
  const g = new Game();
  g.started = g.player.quiet = true;
  maskScrape(g);
  moveBarrel(g);
  g.actions.interact('service');
  arriveAtRelay(g);
  expect(g.ventilation.inside).toBe(true);
  wait(g, 2);
  g.ventilation.operate('duct');
  arriveAtRelay(g);
  expect(g.door10.inside).toBe(true);
  expect(g.ventilation.inside).toBe(false);
  expect(g.player.pos).toEqual(duct.bay);
  expect(g.ventilation.ductKnown).toBe(true);
  expect(g.door10.canEnterReceiving).toBe(false);
  expect(g.vault.hasCard).toBe(false);
  expect(g.security.circuit).toBe('armed');

  // The attendant has turned away by the time Ren has traversed B1.
  g.bay.collectSpare();
  for (let n = 0; g.bay.cabinet.collecting && n < 300; n++) g.tick(1 / 60);
  expect(g.vault.hasCard).toBe(true);
  expect(g.bay.cabinet.empty).toBe(true);
  expect(g.vault.guardHasCard).toBe(true);
  g.ventilation.operate('duct');
  arriveAtRelay(g);
  expect(g.ventilation.inside).toBe(true);
  expect(g.door10.inside).toBe(false);
  expect(g.player.pos).toEqual(relay.duct);
  return g;
}

it('reaches the spare 09 and the vault unseen through B1 without stealing either pass', () => {
  const g = returnWithSpareViaDuct();
  wait(g, 2.4);
  g.ventilation.operate('exit');
  arriveAtRelay(g);
  expect(g.player.pos).toEqual(fixed.service);
  expect(g.security.state).toBe('armed');
  g.actions.interact('door');
  arriveAtRelay(g);
  expect(g.vault.open).toBe(true);
  expect(g.security.state).toBe('off');
  expect(g.security.circuit).toBe('armed');
  expect(g.door10.hasTen).toBe(false);
  expect(g.watch!.passStolen).toBe(false);
  expect(g.security.alarm).toBe(false);
  expect(g.outcome).toBeFalsy();
  expect(g.vision.seen).toBe(0);
});

it('can extract K-17 cleanly after waiting out a patrol cycle below the warehouse', () => {
  const g = returnWithSpareViaDuct();
  // Surface as the patrol finishes its check at 09 and turns toward the lift.
  wait(g, 5.6);
  g.ventilation.operate('exit');
  arriveAtRelay(g);
  g.actions.interact('door');
  arriveAtRelay(g);
  wait(g, .3);
  g.actions.interact('case');
  arriveAtRelay(g);
  expect(g.cargo.carried).toBe(true);
  wait(g, .25);
  g.actions.interact('lift');
  arriveAtRelay(g);
  wait(g, 2);
  expect(g.outcome).toBe('won');
  expect(g.vision.seen).toBe(0);
  expect(g.security.alarm).toBe(false);
});

it('allows cancelling the approach, then commits to a single climb after cutting the wires', () => {
  const g = new Game();
  g.started = g.player.quiet = true;
  maskScrape(g);
  moveBarrel(g);
  g.actions.interact('service');
  arriveAtRelay(g);
  g.ventilation.operate('duct');
  wait(g, .1);
  g.player.stop();
  arriveAtRelay(g);
  expect(g.ventilation.inside).toBe(true);
  expect(g.ventilation.order).toBeUndefined();
  g.ventilation.operate('wires');
  arriveAtRelay(g);
  expect(g.security.circuit).toBe('off');
  g.ventilation.operate('duct');
  for (let i = 0; i < 900 && !g.ventilation.changingFloor; i++) g.tick(1/60);
  expect(g.passages.transit?.id).toBe('duct');
  g.player.stop();
  expect(g.player.go(fixed.service)).toBe(false);
  g.ventilation.operate('exit');
  arriveAtRelay(g);
  expect(g.player.pos).toEqual(duct.bay);
  expect(g.security.circuit).toBe('off');
  expect(g.props.canService).toBe(true);
});

it('can leave the hidden room without disarming the sensors and go back in', () => {
  const g = mission();
  audibleBarrel(g);
  g.actions.interact('service');
  arriveAtRelay(g);
  // Wait in the recess without operating the switch.
  walk(g, relay.wires.x, relay.wires.y);
  expect(g.vision.sees(fixed.service)).toBe(true);
  wait(g, 6);
  g.ventilation.operate('exit');
  arriveAtRelay(g);
  expect(g.ventilation.inside).toBe(false);
  expect(g.security.state).toBe('armed');
  expect(g.player.pos).toEqual(fixed.service);
  g.actions.interact('service');
  arriveAtRelay(g);
  expect(g.ventilation.inside).toBe(true);
  expect(g.security.state).toBe('armed');
});

it('only breaks the guard line behind waist-high cargo when crouched', () => {
  const g = mission();
  for (const [guard, pos] of [
    [pt(5, 4), pt(5, 6)],
    [pt(-1, -1), pt(1, -1)],
    [pt(3, 8), pt(1, 8)],
  ]) {
    g.patrolGuard.pos = guard;
    g.player.pos = pos;
    g.patrolGuard.heading = Math.atan2(pos.x - guard.x, pos.y - guard.y);
    g.player.quiet = false;
    expect(g.vision.sees(pos)).toBe(true);
    expect(ray(g, guard, pos)).toBe(false);
    g.player.quiet = true;
    expect(g.vision.sees(pos)).toBe(false);
  }
  g.patrolGuard.pos = pt(4, 7);
  g.patrolGuard.heading = 0;
  g.player.quiet = false;
  expect(g.vision.sees(pt(4, 9))).toBe(false);
});
it('crouching in place behind the platform breaks aim and standing up exposes Ren again', () => {
  const g = watchingLift();
  g.patrolGuard.pos = pt(5, 4);
  g.patrolGuard.heading = 0;
  g.player.pos = pt(5, 6);
  g.player.quiet = false;
  wait(g, 0.42);
  expect(g.patrol.mode).toBe('aim');
  expect(g.vision.canDuckOutOfSight).toBe(true);
  g.player.quiet = true;
  wait(g, 0.1);
  expect(g.patrol.mode).toBe('report');
  expect(g.patrolGuard.visible).toBe(false);
  wait(g, 2.72); // The guard finishes reporting the lost contact.
  g.player.quiet = false;
  expect(g.vision.sees(g.player.pos)).toBe(true);
});
it('the rattling platform masks a barrel scrape but the same noisy move alone attracts a search', () => {
  const solo = mission();
  audibleBarrel(solo);
  expect(solo.events.audio).toContain('scrape');
  expect(solo.patrol.target).toEqual(fixed.service);
  expect(solo.patrol.mode).toBe('investigate');
  expect(solo.props.barrel).toEqual(pt(1, 8));
  expect(solo.actions.use('barrel')).toBe(false);
  const masked = mission();
  maskScrape(masked);
  moveBarrel(masked);
  expect(masked.events.audio).toContain('scrape');
  expect(masked.props.rattle).toBeGreaterThan(0);
  expect(masked.patrol.mode).toBe('inspect');
  expect(masked.patrol.target).toEqual(masked.props.cart);
  masked.actions.interact('service');
  arriveAtRelay(masked);
  expect(masked.ventilation.inside).toBe(true);
  expect(masked.vision.seen).toBe(0);
  expect(masked.vision.sees(fixed.service)).toBe(false);
  wait(masked, 1);
  expect(masked.props.rattle).toBe(0);
  expect(masked.vault.doorLocked).toBe(false);
});
it('keeps the barrel solid when there is no space to push it', () => {
  const g = mission();
  g.player.pos = pt(2, 7);
  g.patrolGuard.pos = pt(1, 8);
  expect(g.actions.use('barrel')).toBe(false);
  expect(g.props.canService).toBe(false);
  expect(g.props.barrel).toEqual(fixed.service);
});

it('moves continuously down and back up the same shaft in warehouse coordinates', () => {
  const g = mission();
  maskScrape(g);
  moveBarrel(g);
  expect(g.ventilation.relayReveal).toBe(0);
  for (const down of [true, false]) {
    if (down) g.actions.interact('service');
    else {
      g.ventilation.operate('exit');
    }
    let height = g.ventilation.ladderHeight;
    for (let i = 0; i < 400 && g.player.route.length; i++) {
      g.tick(1 / 60);
      const change = (g.ventilation.ladderHeight - height) * (down ? -1 : 1);
      expect(change).toBeGreaterThanOrEqual(-1e-8);
      expect(change).toBeLessThan(0.06);
      if (g.ventilation.changingFloor) expect(g.player.pos).toEqual(fixed.service);
      height = g.ventilation.ladderHeight;
    }
    expect(g.ventilation.inside).toBe(down);
    expect(g.ventilation.relayReveal).toBe(down ? 1 : 0);
    expect(height).toBeCloseTo(down ? -relayDepth : 0);
  }
});

it('requires a completed inspection, even if the guard heard the scrape', () => {
  const g = mission();
  audibleBarrel(g);
  g.actions.interact('service');
  arriveAtRelay(g);
  expect(g.hatch.checkingHatch).toBe(true);
  expect(g.vault.doorLocked).toBe(false);
  expect(g.events.noise(fixed.radio, 10)).toBe(true);
  wait(g, 6);
  expect(g.vault.doorLocked).toBe(false);
});

it('keeps 09 locked after the patrol leaves even if the sensors are switched off', () => {
  const g = mission(['magnet']);
  approachHatch(g);
  service(g);
  expect(g.security.state).toBe('off');
  expect(g.patrol.mode).toBe('patrol');
  expect(g.events.audio).toContain('radio');
  expect(g.vault.doorLocked).toBe(true);
  g.player.pos = pt(2, 3);
  g.actions.interact('door');
  expect(g.player.queued).toBeUndefined();
  expect(g.actions.use('door')).toBe(false);
  expect(g.equipment.magnetic('door')).toBe(false);
  expect(g.actions.use('door', true)).toBe(false);
  expect(g.vault.open).toBe(false);
  expect(path(g, g.player.pos, pt(2, 2))).toBeUndefined();
});

it('intercepts a climb back up while the guard is still at the hatch', () => {
  const g = mission();
  audibleBarrel(g);
  g.actions.interact('service');
  arriveAtRelay(g);
  expect(g.hatch.checkingHatch).toBe(true);
  g.ventilation.operate('exit');
  arriveAtRelay(g);
  expect(g.outcome).toBe('lost');
});

it('does not report a closed hatch when the guard investigates the barrel alone', () => {
  const g = mission();
  audibleBarrel(g);
  g.player.pos = pt(0, 5);
  expect(g.actions.use('locker')).toBe(true);
  wait(g, 3.8);
  expect(g.patrolGuard.pos).toEqual(fixed.service);
  expect(g.patrol.mode).toBe('search');
  expect(g.hatch.hatchOpen).toBe(false);
  wait(g, 4);
  expect(g.vault.doorLocked).toBe(false);
});

it.each([true, false])('requires the patrol badge even when locking down 09 from the hatch, spare=%s', spare => {
  const g = mission();
  audibleBarrel(g);
  g.actions.interact('service');
  arriveAtRelay(g);
  expect(g.hatch.checkingHatch).toBe(true);
  g.vault.hasCard = true;
  g.bay.cabinet.empty = spare;
  g.vault.open = true;
  wait(g, 1.2);
  expect(g.vault.doorLocked).toBe(spare);
  expect(g.vault.open).toBe(!spare);
  expect(g.security.sensorsArmed).toBe(spare);
});

it('checks the ladder from the rim and catches Ren if he waits in the beam', () => {
  const g = mission();
  audibleBarrel(g);
  g.actions.interact('service');
  arriveAtRelay(g);
  expect(dist(g.patrolGuard.pos, fixed.service)).toBe(1);
  wait(g, 0.45);
  expect(g.patrol.mode).toBe('sweep');
  expect(g.hatch.flashlight).toBeDefined();
  expect(g.vault.doorLocked).toBe(true);
  expect(g.patrolGuard.suspicion).toBe(0);
  wait(g, 1);
  expect(g.hatch.inBeam).toBe(true);
  expect(g.patrolGuard.suspicion).toBeGreaterThan(0);
  wait(g, 2);
  expect(g.outcome).toBe('lost');
  expect(g.vision.seen).toBe(1);
});

it('allows a retreat towards the cable during recognition and a safe climb after the sweep', () => {
  const g = mission();
  audibleBarrel(g);
  g.actions.interact('service');
  arriveAtRelay(g);
  wait(g, 1.08);
  expect(g.hatch.inBeam).toBe(true);
  g.ventilation.operate('wires');
  wait(g, .75);
  expect(g.patrol.mode).toBe('sweep');
  expect(g.hatch.inBeam).toBe(false);
  arriveAtRelay(g);
  expect(g.security.state).toBe('off');
  expect(g.hatch.inBeam).toBe(false);
  wait(g, 3);
  expect(g.hatch.flashlight).toBeUndefined();
  g.ventilation.operate('exit');
  arriveAtRelay(g);
  expect(g.ventilation.inside).toBe(false);
  expect(g.vision.seen).toBe(0);
  expect(g.vault.doorLocked).toBe(true);
});

it('the flashlight consumes Last Chance once without revealing a basement tile to warehouse pathfinding', () => {
  const g = mission(['chance']);
  audibleBarrel(g);
  g.actions.interact('service');
  arriveAtRelay(g);
  wait(g, 2);
  expect(g.vault.doorLocked).toBe(true);
  expect(g.equipment.chanceReady).toBe(false);
  expect(g.vision.seen).toBe(0);
  expect(g.patrol.mode).toBe('report');
  expect(g.hatch.flashlight).toBeUndefined();
  expect(g.patrol.target).toEqual(g.patrolGuard.pos);
});
it('the platform prevents both the report and the sweep even if Ren lingers on the landing', () => {
  const g = mission();
  maskScrape(g);
  moveBarrel(g);
  g.actions.interact('service');
  arriveAtRelay(g);
  wait(g, 8);
  expect(g.ventilation.inside).toBe(true);
  expect(g.vision.seen).toBe(0);
  expect(g.vault.doorLocked).toBe(false);
  expect(g.outcome).toBe('');
});
