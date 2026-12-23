import { expect, it } from 'vitest';
import { Game, machines, pace, pt, receivingDoor, spareCard } from '../../../src/pages/shift/game';

function setup() {
  const g = new Game();
  g.started = g.inReceiving = true;
  g.watch!.talking = false;
  g.watch!.wait = 30;
  g.wait = 30;
  return g;
}

it('starts the fan only on arrival, masks sight, and still allows contact', () => {
  const g = setup();
  g.pos = pt(2, 6);
  g.operate('purge');
  g.stop();
  g.advanceFrame(1);
  expect(g.steamLeft).toBe(0);
  g.operate('purge');
  g.advanceFrame(1.65);
  expect(g.pos).toEqual(machines.purge.at);
  expect(g.steamLeft).toBeGreaterThan(7);
  const a = pt(5, 2), b = spareCard;
  expect(g.baySight(a,b)).toBe(false);
  expect(g.baySight(pt(2.3,2), pt(2.7,2))).toBe(true);
  expect(g.baySight(pt(1,4),pt(1,6))).toBe(true);
  expect(g.baySight(pt(5,4),pt(5,6))).toBe(true);
  g.advanceFrame(8 * pace);
  expect(g.baySight(a,b)).toBe(true);
  g.operate('purge');
  g.advanceFrame(.1);
  expect(g.steamLeft).toBe(0);
});

it('sends the warehouse patrol to the lift without moving the card', () => {
  const g = setup();
  g.pos = machines.belt.at;
  g.operate('belt');
  g.advanceFrame(.9);
  g.collectSpare();
  expect(g.route.at(-1)).toEqual(spareCard);
  g.stop();
  expect(g.divertingPatrol).toBe(false);
  g.advanceFrame(1.6);
  expect(g.divertingPatrol).toBe(true);
  g.advanceFrame(4);
  expect(g.guard).toEqual(pt(6,6));
  expect(g.mode).toBe('inspect');
  g.advanceFrame(7);
  expect(g.divertingPatrol).toBe(false);
});

it('allows a single extra chance without changing gear', () => {
  const g = setup();
  g.pos = machines.cache.at;
  g.operate('cache');
  g.advanceFrame(.02);
  expect(g.chanceReady).toBe(true);
  expect(g.cacheEmpty).toBe(true);
  expect(g.loadout).not.toContain('chance');
  g.inReceiving = false;
  g.pos = g.guard;
  g.advanceFrame(.1);
  expect(g.cloakLeft).toBeGreaterThan(0);
  expect(g.chanceReady).toBe(false);
  g.inReceiving = true;
  g.pos = machines.cache.at;
  g.operate('cache');
  g.advanceFrame(.02);
  expect(g.chanceReady).toBe(false);
});

it('cuts remote calls but keeps local shouts', () => {
  const g = setup(), w = g.watch!;
  g.pos = machines.relay.at;
  g.operate('relay');
  g.advanceFrame(.02);
  expect(g.radioCut).toBe(true);
  w.inside = true;
  w.pos = g.pos;
  g.advanceFrame(.65);
  expect(w.pursuit).toBeDefined();
  expect(g.pursuit).toBeUndefined();
  const local = setup();
  local.radioCut = true;
  local.inReceiving = false;
  local.pos = pt(4, 3);
  local.tick(.01);
  expect(local.watch!.pursuit?.backup).toBe(true);
});

it('diverts the attendant around the cage, then resumes the scheduled circuit', () => {
  const g = setup(), w = g.watch!;
  g.pos = machines.belt.at;
  w.inside = true;
  w.pos = pt(4,-1);
  w.heading = Math.PI;
  w.step = 4;
  g.operate('belt');
  g.advanceFrame(2.8);
  expect(w.pos).toEqual(pt(2,-2));
  g.advanceFrame(4);
  expect(w.pos).not.toEqual(pt(2,-2));
  expect(w.pursuit).toBeUndefined();
  expect(g.outcome).toBe('');
});

it('can send a shipment and leave unseen during a regular patrol', () => {
  const g = new Game();
  g.started = true;
  g.advanceFrame(18.1 * pace);
  g.inReceiving = true;
  g.pos = receivingDoor.room;
  g.operate('belt');
  g.advanceFrame(4.4 * pace);
  expect(g.beltProgress).toBeGreaterThan(0);
  expect(g.beltProgress).toBeLessThan(1);
  g.advanceFrame(3 * pace);
  expect(g.divertingPatrol).toBe(true);
  g.approachReceiving();
  g.advanceFrame(7 * pace);
  expect(g.inReceiving).toBe(false);
  expect(g.seen).toBe(0);
  expect(g.outcome).toBe('');
});

it('can reach the rear cubby by diverting the attendant', () => {
  const g = new Game();
  g.started = true;
  g.advanceFrame(18.1 * pace);
  g.inReceiving = true;
  g.pos = receivingDoor.room;
  g.operate('belt');
  g.advanceFrame(4.4 * pace);
  g.quiet = true;
  g.operate('cache');
  g.advanceFrame(6 * pace);
  expect(g.cacheEmpty).toBe(true);
  expect(g.outcome).toBe('');
});

it('starts practice at the bay desk and checks the card lane and rail', () => {
  const g = new Game();
  g.startBayPractice();
  const w = g.watch!;
  expect(g.inReceiving && w.inside).toBe(true);
  expect(w.pos).toEqual(machines.belt.at);
  expect(w.talking).toBe(false);
  g.advanceFrame(4 * pace);
  expect(w.inside).toBe(true);
  expect(g.outcome).toBe('');
  g.advanceFrame(6.5 * pace);
  expect(w.pos).toEqual(spareCard);
  g.advanceFrame(4 * pace);
  expect(w.pursuit).toBeDefined();
});

it.each([true, false])('screens the same badge run only with the jets on, purge=%s', purge => {
  const g = new Game();
  g.startBayPractice();
  if (purge) g.operate('purge');
  else g.go(machines.purge.at);
  g.advanceFrame(2.4 * pace);
  expect(g.pos).toEqual(machines.purge.at);
  g.collectSpare();
  g.advanceFrame(2 * pace);
  expect(g.hasCard).toBe(true);
  g.go(pt(0,5));
  g.advanceFrame(4 * pace);
  expect(g.seen).toBe(purge ? 0 : 1);
  expect(g.detained).toBe(!purge);
});
