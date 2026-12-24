import { expect, it } from 'vitest';
import { Game, pace, pt, threshold } from '../../../src/entities/shift';
import { accessInfo, createAccessFocus, createCargoFocus } from '../../../src/pages/shift/access';

it('pairs each reader with its own badge and highlights only the acquired pass', () => {
  const g = new Game();
  g.start();
  const focus = createAccessFocus();
  expect(focus(g)).toBeUndefined();
  expect(accessInfo(g, '09').owner).toBe(g.patrolGuard);
  expect(accessInfo(g, '10').owner).toBe(g.watch);
  g.door10.collectPass();
  expect(focus(g)).toBe('10');
  expect(accessInfo(g, '10')).toMatchObject({ ready: true, owner: undefined });
  expect(accessInfo(g, '09').ready).toBe(false);
  expect(focus(g, '09')).toBe('09');
  g.vault.collectCard();
  expect(focus(g)).toBe('09');
  g.time += 4.1 * pace;
  expect(focus(g)).toBeUndefined();
  expect(focus(new Game())).toBeUndefined();
});

it('distinguishes a guard in the way from a permanent lockout', () => {
  const g = new Game();
  g.start();
  g.vault.collectCard();
  g.player.pos = pt(2, 4);
  g.patrolGuard.pos = threshold;
  expect(accessInfo(g, '09').text).toBe('Патрульный у двери');
  g.patrolGuard.pos = pt(5, 5);
  expect(accessInfo(g, '09').text).toBe('Карта №09 у тебя');
  g.vault.lockDoor();
  expect(accessInfo(g, '09')).toMatchObject({ blocked: true, owner: undefined });
  expect(accessInfo(g, '09').text).toContain('перила');
});

it('shows the vault after returning with the spare pass, then clears the cue on opening', () => {
  const g = new Game();
  g.startBayPractice();
  const focus = createAccessFocus();
  focus(g);
  g.vault.collectCard();
  expect(focus(g)).toBeUndefined();
  g.door10.enterRoom(false);
  expect(focus(g)).toBe('09');
  g.vault.setVaultDoor(true);
  expect(focus(g)).toBeUndefined();
});

it('points to the case, then the panel, and restores the panel on arrival', () => {
  const g = new Game();
  g.start();
  g.player.pos = pt(0, 0);
  const goal = createCargoFocus();
  expect(goal(g)).toBeUndefined();
  g.vault.setVaultDoor(true);
  expect(goal(g)).toBe('case');
  g.cargo.parcel = { kind: 'ren' };
  expect(goal(g)).toBe('lift');
  g.time += 4.1 * pace;
  expect(goal(g)).toBeUndefined();
  g.player.pos = pt(7, 7);
  expect(goal(g)).toBe('lift');
  expect(g.lift.departing).toBe(false);
  g.cargo.parcel = { kind: 'floor', p: pt(7, 7) };
  expect(goal(g)).toBeUndefined();
});

it('tracks the actual sentry at the receiving door and clears the marker on departure', () => {
  const g = new Game();
  g.start();
  g.door10.collectPass();
  g.watch!.pos = g.door10.landing;
  expect(accessInfo(g, '10').sentry).toBe(g.watch);
  g.watch!.pos = pt(7, 4);
  expect(accessInfo(g, '10').hazard).toBeUndefined();
});
