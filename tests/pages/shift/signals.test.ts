import {
  Game, pace, pt, receivingDoor, spareCard, diagnosticLabel, guardSignal, readerState, message,
} from '../../../src/entities/shift';
import { expect, it } from 'vitest';

it('follows each guard through suspicion, chase, loss and capture independently', () => {
  const g = new Game();
  for (const guard of g.guards) {
    expect(guardSignal(g, guard)).toBeUndefined();
    guard.suspicion = .4;
    expect(guardSignal(g, guard)).toBe('suspicion');
    guard.pursuit = { last: g.player.pos, lost: 0, reaction: .2, grip: 0, checking: 0 };
    expect(guardSignal(g, guard)).toBe('chase');
    guard.pursuit.lost = .1;
    expect(guardSignal(g, guard)).toBe('search');
    guard.pursuit.coverDoor = true;
    expect(guardSignal(g, guard)).toBe('cover');
    guard.pursuit.lost = 0;
    guard.pursuit.grip = .05;
    expect(guardSignal(g, guard)).toBe('grip');
    guard.pursuit = undefined;
    guard.suspicion = 0;
  }
});

it('counts down to the actual event without duplicating the terminal in the footer', () => {
  const g = new Game();
  g.security.diagnosticLeft = 2.4 * pace;
  g.events.note('Лазеры отключены на 8 с', 'terminal');
  expect(message(g, 'full', true, false)).toBe('');
  expect(diagnosticLabel(g)).toBe('Лазеры · 3 с');
  g.cargo.parcel = { kind: 'ren' };
  expect(diagnosticLabel(g)).toBe('Проверка · 3 с');
  g.security.diagnosticLeft = 0;
  expect(diagnosticLabel(g)).toBe('');
});

it('distinguishes a missing card, a busy threshold, a scan and an open vault', () => {
  const g = new Game();
  g.started = true;
  g.player.pos = pt(2, 3);
  g.patrolGuard.pos = pt(5, 5);
  expect(readerState(g, '09')).toBe('locked');
  g.actions.interact('door');
  expect(g.events.response).toMatchObject({ target: '09', state: 'denied', caption: 'Нужен №09' });
  expect(message(g, 'full', true, false)).toBe('');
  g.vault.hasCard = true;
  expect(readerState(g, '09')).toBe('ready');
  g.patrolGuard.pos = pt(2, 2.5);
  expect(readerState(g, '09')).toBe('blocked');
  expect(g.actions.use('door')).toBe(false);
  expect(g.events.response?.state).toBe('blocked');
  g.patrolGuard.pos = pt(5, 5);
  expect(g.actions.use('door')).toBe(true);
  expect(g.events.response).toMatchObject({ target: '09', state: 'accepted' });
  expect(readerState(g, '09')).toBe('open');
  expect(g.security.sensorsArmed).toBe(false);
  expect(g.actions.use('door')).toBe(true);
  expect(readerState(g, '09')).toBe('ready');
  g.vault.doorLocked = true;
  expect(readerState(g, '09')).toBe('locked');
});

it('shows a watched exit separately from a blocked exit and still checks entry on an open door', () => {
  const g = new Game();
  g.startBayPractice();
  g.door10.hasTen = false;
  g.patrolGuard.pos = pt(5, 1);
  expect(readerState(g, '10')).toBe('watched');
  g.patrolGuard.pos = receivingDoor.hall;
  expect(readerState(g, '10')).toBe('blocked');
  g.transfer.approach();
  g.tick(1 / 60);
  expect(g.events.response).toMatchObject({ target: '10', state: 'blocked' });
  expect(g.door10.inside).toBe(true);
  g.patrolGuard.pos = pt(5, 1);
  g.transfer.approach();
  g.tick(1 / 60);
  expect(g.door10.inside).toBe(false);
  expect(g.events.response).toMatchObject({ target: '10', state: 'accepted', inside: false });
  g.advanceFrame(g.door10.duration);
  expect(g.watch!.aperture(g.time)).toBeGreaterThan(0);
  expect(readerState(g, '10')).toBe('locked');
  g.transfer.approach();
  g.tick(1 / 60);
  expect(g.events.response).toMatchObject({ target: '10', state: 'denied', caption: 'Нужен №10' });
});

it('confirms the spare pass at the cabinet only once it has been collected', () => {
  const g = new Game();
  g.startBayPractice();
  g.player.pos = spareCard;
  g.bay.collectSpare();
  g.tick(1 / 60);
  expect(g.events.response).toBeUndefined();
  g.advanceFrame(.8 * pace);
  expect(g.events.response).toMatchObject({ target: 'cabinet', state: 'accepted', inside: true });
  expect(g.vault.hasCard && g.vault.guardHasCard).toBe(true);
  expect(message(g, 'full', true, false)).toBe('');
});
