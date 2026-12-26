import { expect, it } from 'vitest';
import { Game, machines, pace, pt, receivingDoor, spareCard } from '../../../src/entities/shift';

function setup() {
  const g = new Game();
  g.player.quiet = false;
  g.started = g.door10.inside = true;
  g.watch!.talking = false;
  g.watch!.wait = 30;
  g.patrolGuard.wait = 30;
  return g;
}

it('starts the fan only on arrival, masks sight, and still allows contact', () => {
  const g = setup();
  g.player.pos = pt(2, 6);
  g.bay.operate('purge');
  g.player.stop();
  g.advanceFrame(1);
  expect(g.bay.steamLeft).toBe(0);
  g.bay.operate('purge');
  g.advanceFrame(1.65);
  expect(g.player.pos).toEqual(machines.purge.at);
  expect(g.bay.steamLeft).toBeGreaterThan(7);
  const a = pt(5, 2), b = spareCard;
  expect(g.bay.baySight(a,b)).toBe(false);
  expect(g.bay.baySight(pt(2.3,2), pt(2.7,2))).toBe(true);
  expect(g.bay.baySight(pt(1,4),pt(1,6))).toBe(true);
  expect(g.bay.baySight(pt(5,4),pt(5,6))).toBe(true);
  g.advanceFrame(8 * pace);
  expect(g.bay.baySight(a,b)).toBe(true);
  g.bay.operate('purge');
  g.advanceFrame(.1);
  expect(g.bay.steamLeft).toBe(0);
});

it('sends the warehouse patrol to the lift without moving the card', () => {
  const g = setup();
  g.player.pos = machines.belt.at;
  g.bay.operate('belt');
  g.advanceFrame(.9);
  g.bay.collectSpare();
  expect(g.player.route.at(-1)).toEqual(spareCard);
  g.player.stop();
  expect(g.bay.divertingPatrol).toBe(false);
  g.advanceFrame(1.6);
  expect(g.bay.divertingPatrol).toBe(true);
  g.advanceFrame(4);
  expect(g.patrolGuard.pos).toEqual(pt(6,6));
  expect(g.patrol.mode).toBe('inspect');
  g.advanceFrame(7);
  expect(g.bay.divertingPatrol).toBe(false);
});

it('allows a single extra chance without changing gear', () => {
  const g = setup();
  g.player.pos = machines.cache.at;
  g.bay.operate('cache');
  g.advanceFrame(.02);
  expect(g.equipment.chanceReady).toBe(true);
  expect(g.bay.cacheEmpty).toBe(true);
  expect(g.loadout).not.toContain('chance');
  g.door10.inside = false;
  g.player.pos = g.patrolGuard.pos;
  g.advanceFrame(.1);
  expect(g.equipment.cloakLeft).toBeGreaterThan(0);
  expect(g.equipment.chanceReady).toBe(false);
  g.door10.inside = true;
  g.player.pos = machines.cache.at;
  g.bay.operate('cache');
  g.advanceFrame(.02);
  expect(g.equipment.chanceReady).toBe(false);
});

it('cuts remote calls but keeps local shouts', () => {
  const g = setup(), w = g.watch!;
  g.player.pos = machines.relay.at;
  g.bay.operate('relay');
  g.advanceFrame(.02);
  expect(g.bay.radioCut).toBe(true);
  w.inside = true;
  w.pos = g.player.pos;
  g.advanceFrame(.65);
  expect(w.pursuit).toBeDefined();
  expect(g.patrolGuard.pursuit).toBeUndefined();
  const local = setup();
  local.bay.radioCut = true;
  local.door10.inside = false;
  local.player.pos = pt(4, 3);
  local.tick(.01);
  expect(local.watch!.pursuit?.backup).toBe(true);
});

it('diverts the attendant around the cage, then resumes the scheduled circuit', () => {
  const g = setup(), w = g.watch!;
  g.player.pos = machines.belt.at;
  w.inside = true;
  w.pos = pt(4,-1);
  w.heading = Math.PI;
  w.step = 4;
  g.bay.operate('belt');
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
  g.player.quiet = false;
  g.door10.inside = true;
  g.player.pos = receivingDoor.room;
  g.bay.operate('belt');
  g.advanceFrame(4.4 * pace);
  expect(g.bay.beltProgress).toBeGreaterThan(0);
  expect(g.bay.beltProgress).toBeLessThan(1);
  g.advanceFrame(3 * pace);
  expect(g.bay.divertingPatrol).toBe(true);
  g.transfer.approach();
  g.advanceFrame(7 * pace);
  expect(g.door10.inside).toBe(false);
  expect(g.vision.seen).toBe(0);
  expect(g.outcome).toBe('');
});

it('can reach the rear cubby by diverting the attendant', () => {
  const g = new Game();
  g.started = true;
  g.advanceFrame(18.1 * pace);
  g.player.quiet = false;
  g.door10.inside = true;
  g.player.pos = receivingDoor.room;
  g.bay.operate('belt');
  g.advanceFrame(4.4 * pace);
  g.player.quiet = true;
  g.bay.operate('cache');
  g.advanceFrame(6 * pace);
  expect(g.bay.cacheEmpty).toBe(true);
  expect(g.outcome).toBe('');
});

it('starts practice at the bay desk and checks the card lane and rail', () => {
  const g = new Game();
  g.startBayPractice();
  g.player.quiet = false;
  const w = g.watch!;
  expect(g.door10.inside && w.inside).toBe(true);
  expect(w.pos).toEqual(machines.belt.at);
  expect(w.talking).toBe(false);
  g.advanceFrame(4 * pace);
  expect(w.inside).toBe(true);
  expect(g.outcome).toBe('');
  g.advanceFrame(9.5 * pace);
  expect(w.pos).toEqual(spareCard);
  g.advanceFrame(5 * pace);
  expect(w.pursuit).toBeDefined();
});

it.each([true, false])('screens the same badge run only with the jets on, purge=%s', purge => {
  const g = new Game();
  g.startBayPractice();
  g.player.quiet = false;
  if (purge) g.bay.operate('purge');
  else g.player.go(machines.purge.at);
  g.advanceFrame(2.4 * pace);
  expect(g.player.pos).toEqual(machines.purge.at);
  g.bay.collectSpare();
  g.advanceFrame(2 * pace);
  expect(g.vault.hasCard).toBe(true);
  g.player.go(pt(0,5));
  g.advanceFrame(4 * pace);
  expect(g.vision.seen).toBe(purge ? 0 : 1);
  expect(g.chase.detained).toBe(!purge);
});
