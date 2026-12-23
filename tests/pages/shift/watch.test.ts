import { expect, it } from 'vitest';
import { Game, fixed, pt, receivingDoor, receivingOrigin, seconds } from '../../../src/pages/shift/game';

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
  const crossing = g.crossingRequested;
  for (let i = 0; i < 800 && !g.outcome &&
    (g.route.length || g.crossingRequested || g.doorProgress < 1 || g.transit || g.queued || g.cabinet.collecting); i++)
    g.tick(1 / 60);
  if (!crossing) g.advanceFrame(.51);
  expect(g.outcome).not.toBe('lost');
  expect(g.route).toHaveLength(0);
}

it('keeps the conversation and the repeated circuit independent of optics and staffing changes', () => {
  const g = start(), w = g.watch!;
  expect(new Game([], false, { staffed: false }).watch).toBeUndefined();
  expect(g.at('case')).toEqual(fixed.case);
  until(g, 3);
  expect(w.speech(g.time)?.second).toBe(true);
  g.forecast();
  expect(w.talking).toBe(true);
  until(g, 4.1);
  expect(w.talking).toBe(false);
  until(g, 10.5);
  expect(w.inside).toBe(true);
  expect(w.aperture(g.time)).toBe(1);
  until(g, 11.3);
  expect(w.aperture(g.time)).toBe(0);
  until(g, 40);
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
  g.quiet = true;
  g.interact('tunnel');
  finish(g);
  expect(g.pos).toEqual(pt(7, 2));
  expect(w.canSteal(g)).toBe(true);
  w.steal(g);
  expect(g.hasTen).toBe(true);
  expect(w.passStolen).toBe(true);
  expect(w.badge()).toBeUndefined();
  expect(g.hasCard).toBe(false);
  g.go(pt(7, 2));
  finish(g);
  for (let i = 0; i < 180 && !w.missing; i++) g.tick(1 / 60);
  expect(w.missing).toBe(true);
  expect(w.inside).toBe(false);
  g.approachReceiving();
  finish(g);
  expect(g.inReceiving).toBe(true);
  expect(g.sensorsArmed).toBe(true);
}

it('steals 10 from behind via the tunnel and leaves 09 armed', () => {
  stealTen(start());
  expect(start().hasTen).toBe(false);
});

it('uses the same low and high cover for both guards in receiving', () => {
  const g = start(), w = g.watch!;
  w.inside = true;
  w.pos = pt(5, 4);
  expect(w.line(g, pt(2, 4))).toBe(false);
  expect(w.line(g, pt(5, 1))).toBe(true);
  w.pos = pt(5, 3);
  expect(w.line(g, pt(2, 3))).toBe(true);
  g.guardInside = true;
  w.talking = false;
  g.guard = w.pos;
  g.heading = w.heading = -Math.PI/2;
  for (const quiet of [false, true]) {
    g.quiet = quiet;
    expect(w.sees(g, pt(2,3))).toBe(!quiet);
    expect(g.seesInBay(pt(2,3))).toBe(!quiet);
  }
  expect(w.line(g, pt(5,1))).toBe(true);
});

function collectSpareAndReturn(g: Game) {
  expect(g.canPickUp).toBe(false);
  g.interact('rail');
  finish(g);
  g.collectSpare();
  finish(g);
  expect(g.hasCard && g.guardHasCard && g.sensorsArmed).toBe(true);
  g.go(receivingDoor.room);
  expect(g.route).toContainEqual(pt(0, 3));
  finish(g);
  until(g, 27);
  g.approachReceiving();
  finish(g);
  expect(g.inReceiving).toBe(false);
}

function collectCargo(g: Game) {
  g.interact('door');
  finish(g);
  expect(g.security).toBe('off');
  g.interact('case');
  finish(g);
  expect(g.cargo).toBe(true);
  g.quiet = false;
}

function escapeThroughTunnel(g: Game) {
  g.interact('tunnel');
  for (let i = 0; i < 240 && !g.transit; i++) g.tick(1 / 60);
  g.holdTunnel();
  g.advanceFrame(8);
  expect(g.leaveTunnel()).toBe(true);
  finish(g);
  g.interact('lift');
  finish(g);
  g.advanceFrame(2);
  expect(g.outcome).toBe('won');
}

it('extracts K-17 with a stolen 10 and the spare 09 without implants', () => {
  const g = start();
  stealTen(g);
  g.quiet = false;
  collectSpareAndReturn(g);
  expect(g.hasTen).toBe(true);
  g.quiet = true;
  g.go(pt(6, 2));
  finish(g);
  g.go(pt(5, 2));
  finish(g);
  // Draw his attention back to the reader to cross the aisle to 09.
  until(g, 33);
  expect(g.throwBolt(pt(7, 1))).toBe(true);
  until(g, 35);
  collectCargo(g);
  expect(g.seen).toBe(0);
  // Step out of the patrol's sight until he finishes inspecting the vault.
  g.go(pt(-1, 0));
  g.advanceFrame(7);
  g.interact('rail');
  for (let i = 0; i < 800 && g.route.length && !g.outcome; i++) g.tick(1 / 60);
  expect(g.cargo).toBe(true);
  escapeThroughTunnel(g);
});

function takeCargo(setup: { capture?: boolean; radio?: boolean }) {
  // Start on the receiving landing with the regular circuit in progress.
  const g = start(setup);
  until(g, 12);
  g.inReceiving = true;
  g.pos = receivingDoor.room;
  collectSpareAndReturn(g);
  expect(g.hasTen).toBe(false);
  g.quiet = true;
  g.go(pt(5, 2));
  finish(g);
  until(g, 35);
  collectCargo(g);
  // The returning watch now sees the case from the aisle. Step back until he turns.
  g.go(pt(-1, 0));
  g.advanceFrame(3.1);
  expect(g.pos).toEqual(pt(-1, 0));
  // Slip behind the crates as the patrol leaves the vault.
  g.go(pt(2, 0));
  g.advanceFrame(1.15);
  g.quiet = true;
  g.go(pt(3, -2));
  g.advanceFrame(2);
  expect(g.open).toBe(true);
  expect(g.sensorsArmed).toBe(false);
  expect(g.alarm).toBe(false);
  expect(g.seen).toBe(0);
  g.quiet = false;
  return g;
}

it.each([{}, { radio: false }, { capture: false }])('extracts K-17 without implants with guard settings %j', setup => {
  const g = takeCargo(setup);
  // With the legacy ranged response, let the next patrol pass the open doorway.
  g.advanceFrame(setup.capture === false ? 19.9 : 4.2);
  g.interact('rail');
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
  g.pos = receivingDoor.hall;
  g.approachReceiving();
  g.tick(1 / 60);
  expect(g.inReceiving).toBe(false);
  expect(g.doorProgress).toBe(1);
  expect(g.msg).toContain('пропуск №10');
});

it('allows exit without a pass, but the same opening cannot be used to re-enter', () => {
  const g = new Game();
  g.startBayPractice();
  g.hasTen = false;
  g.approachReceiving();
  finish(g);
  expect(g.inReceiving).toBe(false);
  expect(g.watch!.aperture(g.time)).toBeGreaterThan(0);
  g.approachReceiving();
  g.tick(1 / 60);
  expect(g.inReceiving).toBe(false);
  expect(g.msg).toContain('пропуск №10');
});

it('grants only 10 in receiving practice, without stealing the original, and allows a quick return', () => {
  const g = new Game();
  g.startBayPractice();
  expect(g.hasTen).toBe(true);
  expect(g.hasCard).toBe(false);
  expect(g.watch!.passStolen).toBe(false);
  expect(g.watch!.badge()).toBe('10');
  g.approachReceiving();
  finish(g);
  expect(g.inReceiving).toBe(false);
  g.advanceFrame(.08);
  const gap = g.watch!.aperture(g.time);
  expect(gap).toBeGreaterThan(0);
  expect(gap).toBeLessThan(1);
  g.approachReceiving();
  g.tick(.001);
  expect(g.watch!.aperture(g.time)).toBeCloseTo(gap, 1);
  finish(g);
  expect(g.inReceiving).toBe(true);
  g.advanceFrame(.2);
  expect(g.watch!.aperture(g.time)).toBe(0);
  expect(start().hasTen).toBe(false);
});

it('keeps 10 locked for the holder of 09', () => {
  const g = start();
  g.hasCard = true;
  g.pos = receivingDoor.hall;
  g.approachReceiving();
  finish(g);
  expect(g.inReceiving).toBe(false);
  expect(g.msg).toContain('пропуск');
});

it.each([false, true])('intercepts a witnessed crawl with cargo, hiding=%s', hide => {
  const g = takeCargo({ radio: false });
  g.advanceFrame(3.8);
  g.interact('rail');
  finish(g);
  g.interact('tunnel');
  for (let i = 0; i < 240 && !g.transit; i++) g.tick(1 / 60);
  g.advanceFrame(.8);
  expect(g.pursuit?.tunnelExit).toEqual(pt(7, 4));
  if (hide) g.holdTunnel();
  g.advanceFrame(3);
  expect(g.detained).toBe(!hide);
  if (hide) {
    expect(g.waitingInside).toBe(true);
    expect(g.guard).toEqual(pt(7, 4));
    expect(g.leaveTunnel(true)).toBe(true);
    g.advanceFrame(1.7);
    expect(g.pos).toEqual(pt(7, 2));
    expect(g.outcome).toBe('');
  }
});
