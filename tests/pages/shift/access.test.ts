import { expect, it } from 'vitest';
import { Game, pace, pt, threshold } from '../../../src/entities/shift';
import { accessInfo, createAccessFocus } from '../../../src/pages/shift/access';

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
  expect(accessInfo(g, '09').text).toContain('отойти');
  g.patrolGuard.pos = pt(5, 5);
  expect(accessInfo(g, '09').text).toContain('Открой');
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
