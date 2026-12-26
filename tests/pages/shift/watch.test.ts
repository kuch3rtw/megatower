import { expect, it } from 'vitest';
import { forecastPatrol, Game, fixed, pt, receivingDoor, receivingOrigin, seconds } from '../../../src/entities/shift';

function start(setup: { capture?: boolean; radio?: boolean } = {}) {
  const g = new Game([], false, setup);
  g.started = true;
  return g;
}

function until(g: Game, time: number) {
  while (!g.outcome && seconds(g.time) < time) g.tick(1 / 60);
  expect(g.outcome).toBe('');
}

function finish(g: Game) {
  const crossing = g.door10.crossingRequested;
  for (let i = 0; i < 800 && !g.outcome &&
    (g.player.route.length || g.door10.crossingRequested || g.door10.progress < 1 || g.passages.transit || g.player.queued || g.bay.cabinet.collecting); i++)
    g.tick(1 / 60);
  if (!crossing) g.advanceFrame(.51);
  expect(g.outcome).not.toBe('lost');
  expect(g.player.route).toHaveLength(0);
}

it('keeps the conversation and the repeated circuit independent of optics and staffing changes', () => {
  const g = start(), w = g.watch!;
  expect(new Game([], false, { staffed: false }).watch).toBeUndefined();
  expect(g.targets.at('case')).toEqual(fixed.case);
  until(g, 3);
  expect(w.speech(g.time)?.second).toBe(true);
  forecastPatrol(g);
  expect(w.talking).toBe(true);
  until(g, 4.1);
  expect(w.talking).toBe(false);
  until(g, 10.5);
  expect(w.inside).toBe(true);
  expect(w.aperture(g.time)).toBe(1);
  until(g, 11.3);
  expect(w.aperture(g.time)).toBe(0);
  until(g, 43);
  expect(w.inside).toBe(false);
  until(g, 60);
  expect(w.inside).toBe(true);
});

it('walks at patrol speed through the door in both directions, including the grid change', () => {
  const g = start(), w = g.watch!;
  const y = () => w.pos.y + (w.inside ? receivingOrigin.y : 0);
  for (const direction of [-1, 1]) {
    while (!w.crossing && !g.outcome && seconds(g.time) < 45) g.tick(1 / 60);
    expect(w.crossing).toBeGreaterThan(0);
    expect(w.blocksDoor()).toBe(true);
    const startY = y();
    while (w.crossing && !g.outcome) {
      const before = y(), dt = Math.min(1 / 60, w.crossing);
      g.tick(dt);
      expect(y() - before).toBeCloseTo(direction * w.route.speed * dt);
    }
    expect(y() - startY).toBeCloseTo(2 * direction);
    expect(w.blocksDoor()).toBe(true);
    g.advanceFrame(.6);
    expect(w.blocksDoor()).toBe(false);
  }
});

function stealTen(g: Game) {
  const w = g.watch!;
  g.player.quiet = true;
  g.actions.interact('tunnel');
  for (let i = 0; i < 600 && (g.player.route.length || g.passages.transit || g.player.queued); i++) g.tick(1 / 60);
  expect(g.player.go(pt(7, 2))).toBe(true);
  finish(g);
  expect(g.player.pos).toEqual(pt(7, 2));
  expect(w.canSteal(g)).toBe(true);
  w.steal(g);
  expect(g.door10.hasTen).toBe(true);
  expect(w.passStolen).toBe(true);
  expect(w.badge()).toBeUndefined();
  expect(g.vault.hasCard).toBe(false);
  g.player.go(pt(7, 2));
  finish(g);
  for (let i = 0; i < 180 && !w.missing; i++) g.tick(1 / 60);
  expect(w.missing).toBe(true);
  expect(w.inside).toBe(false);
  g.transfer.approach();
  finish(g);
  expect(g.door10.inside).toBe(true);
  expect(g.security.sensorsArmed).toBe(true);
}

it('steals 10 from behind via the tunnel and leaves 09 armed', () => {
  stealTen(start());
  expect(start().door10.hasTen).toBe(false);
});

it('uses the same low and high cover for both guards in receiving', () => {
  const g = start(), w = g.watch!;
  g.player.quiet = false;
  w.inside = true;
  w.pos = pt(5, 4);
  expect(w.line(g, pt(2, 4))).toBe(false);
  expect(w.line(g, pt(5, 1))).toBe(true);
  w.pos = pt(5, 3);
  expect(w.line(g, pt(2, 3))).toBe(true);
  g.patrolGuard.inside = true;
  w.talking = false;
  g.patrolGuard.pos = w.pos;
  g.patrolGuard.heading = w.heading = -Math.PI/2;
  for (const quiet of [false, true]) {
    g.player.quiet = quiet;
    expect(w.sees(g, pt(2,3))).toBe(!quiet);
    expect(g.vision.seesInBay(pt(2,3))).toBe(!quiet);
  }
  expect(w.line(g, pt(5,1))).toBe(true);
});

function collectSpareAndReturn(g: Game) {
  expect(g.cargo.canPickUp).toBe(false);
  g.actions.interact('rail');
  finish(g);
  g.bay.collectSpare();
  finish(g);
  expect(g.vault.hasCard && g.vault.guardHasCard && g.security.sensorsArmed).toBe(true);
  g.player.go(receivingDoor.room);
  expect(g.player.route).toContainEqual(pt(0, 3));
  finish(g);
  until(g, 27);
  g.transfer.approach();
  finish(g);
  expect(g.door10.inside).toBe(false);
}

function collectCargo(g: Game) {
  g.actions.interact('door');
  finish(g);
  expect(g.security.state).toBe('off');
  g.actions.interact('case');
  finish(g);
  expect(g.cargo.carried).toBe(true);
  g.player.quiet = false;
}

function escapeThroughTunnel(g: Game) {
  g.actions.interact('tunnel');
  for (let i = 0; i < 240 && !g.passages.transit; i++) g.tick(1 / 60);
  g.passages.holdTunnel();
  g.advanceFrame(8);
  expect(g.passages.leaveTunnel()).toBe(true);
  finish(g);
  g.actions.interact('lift');
  finish(g);
  g.advanceFrame(2);
  expect(g.outcome).toBe('won');
}

it('extracts K-17 with a stolen 10 and the spare 09 without implants', () => {
  const g = start();
  stealTen(g);
  g.player.quiet = false;
  collectSpareAndReturn(g);
  expect(g.door10.hasTen).toBe(true);
  g.player.quiet = true;
  g.player.go(pt(6, 2));
  finish(g);
  g.player.go(pt(5, 2));
  finish(g);
  // Draw his attention back to the reader to cross the aisle to 09.
  until(g, 33);
  expect(g.equipment.throwBolt(pt(7, 1))).toBe(true);
  until(g, 35);
  collectCargo(g);
  expect(g.vision.seen).toBe(0);
  // Wait behind the vault cargo for a clear return through the open shutter.
  g.player.go(pt(-1, 0));
  g.advanceFrame(17.5);
  expect(g.cargo.carried).toBe(true);
  g.player.go(pt(2, 3));
  finish(g);
  g.actions.interact('lift');
  finish(g);
  g.advanceFrame(2);
  expect(g.outcome).toBe('won');
});

function takeCargo(setup: { capture?: boolean; radio?: boolean }) {
  // Start on the receiving landing with the regular circuit in progress.
  const g = start(setup);
  until(g, 12);
  g.player.quiet = false;
  g.door10.inside = true;
  g.player.pos = receivingDoor.room;
  collectSpareAndReturn(g);
  expect(g.door10.hasTen).toBe(false);
  g.player.quiet = true;
  g.player.go(pt(5, 2));
  finish(g);
  until(g, 35);
  collectCargo(g);

  // The returning watch now sees the case from the aisle. Step back until he turns.
  g.player.go(pt(-1, 0));
  g.advanceFrame(3.1);
  expect(g.player.pos).toEqual(pt(-1, 0));
  // Slip behind the crates as the patrol leaves the vault.
  g.player.go(pt(2, 0));
  expect(g.player.route).toContainEqual(pt(1, -2));
  g.advanceFrame(1.15);
  g.player.quiet = true;
  expect(g.player.go(pt(2, -2))).toBe(true);
  g.advanceFrame(2);
  expect(g.vault.open).toBe(true);
  expect(g.security.sensorsArmed).toBe(false);
  expect(g.security.alarm).toBe(false);
  expect(g.vision.seen).toBe(0);
  g.player.quiet = false;
  return g;
}

it.each([{}, { radio: false }, { capture: false }])('extracts K-17 without implants with guard settings %j', setup => {
  const g = takeCargo(setup);
  // Let the next patrol pass the open doorway.
  g.advanceFrame(20.5);
  g.actions.interact('rail');
  finish(g);
  // The landing is audible to both guards. Break sight in the tunnel.
  escapeThroughTunnel(g);
});

it('denies tailgating after the attendant has cleared the open door', () => {
  const g = start();
  until(g, 12);
  const w = g.watch!;
  expect(w.inside).toBe(true);
  expect(w.blocksDoor()).toBe(false);
  expect(w.aperture(g.time)).toBe(0);
  w.open(g.time - .2, 1);
  expect(w.aperture(g.time)).toBe(1);
  g.player.pos = receivingDoor.hall;
  g.transfer.approach();
  g.tick(1 / 60);
  expect(g.door10.inside).toBe(false);
  expect(g.door10.progress).toBe(1);
  expect(g.events.msg).toContain('пропуск №10');
});

it('allows exit without a pass, but the same opening cannot be used to re-enter', () => {
  const g = new Game();
  g.startBayPractice();
  g.door10.hasTen = false;
  g.transfer.approach();
  finish(g);
  expect(g.door10.inside).toBe(false);
  expect(g.watch!.aperture(g.time)).toBeGreaterThan(0);
  g.transfer.approach();
  g.tick(1 / 60);
  expect(g.door10.inside).toBe(false);
  expect(g.events.msg).toContain('пропуск №10');
});

it('grants only 10 in receiving practice, without stealing the original, and allows a quick return', () => {
  const g = new Game();
  g.startBayPractice();
  expect(g.door10.hasTen).toBe(true);
  expect(g.vault.hasCard).toBe(false);
  expect(g.watch!.passStolen).toBe(false);
  expect(g.watch!.badge()).toBe('10');
  g.transfer.approach();
  finish(g);
  expect(g.door10.inside).toBe(false);
  g.advanceFrame(.08);
  const gap = g.watch!.aperture(g.time);
  expect(gap).toBeGreaterThan(0);
  expect(gap).toBeLessThan(1);
  g.transfer.approach();
  g.tick(.001);
  expect(g.watch!.aperture(g.time)).toBeCloseTo(gap, 1);
  finish(g);
  expect(g.door10.inside).toBe(true);
  g.advanceFrame(.2);
  expect(g.watch!.aperture(g.time)).toBe(0);
  expect(start().door10.hasTen).toBe(false);
});

it('keeps 10 locked for the holder of 09', () => {
  const g = start();
  g.vault.hasCard = true;
  g.player.pos = receivingDoor.hall;
  g.transfer.approach();
  finish(g);
  expect(g.door10.inside).toBe(false);
  expect(g.events.msg).toContain('пропуск');
});

it.each([false, true])('intercepts a witnessed crawl with cargo, hiding=%s', hide => {
  const g = takeCargo({ radio: false });
  g.advanceFrame(19.5);
  g.actions.interact('rail');
  finish(g);
  g.actions.interact('tunnel');
  for (let i = 0; i < 240 && !g.passages.transit; i++) g.tick(1 / 60);
  g.advanceFrame(.8);
  expect(g.patrolGuard.pursuit?.tunnelExit).toEqual(pt(8, 4));
  if (hide) g.passages.holdTunnel();
  g.advanceFrame(3);
  expect(g.chase.detained).toBe(!hide);
  if (hide) {
    expect(g.passages.waitingInside).toBe(true);
    expect(g.patrolGuard.pos).toEqual(pt(8, 4));
    expect(g.passages.leaveTunnel(true)).toBe(true);
    g.advanceFrame(1.7);
    expect(g.player.pos).toEqual(pt(8, 2));
    expect(g.outcome).toBe('');
  }
});
