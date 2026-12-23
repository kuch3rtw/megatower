import { expect, it } from 'vitest';
import { Game, pace, pt, receivingDoor, spareCard } from '../../../src/pages/shift/game';
import { diagnosticLabel, guardSignal, readerState } from '../../../src/pages/shift/signals';
import { message } from '../../../src/pages/shift/hints';

it('follows each guard through suspicion, chase, loss and capture independently', () => {
  const g = new Game();
  for (const guard of g.guards) {
    expect(guardSignal(g, guard)).toBeUndefined();
    guard.suspicion = .4;
    expect(guardSignal(g, guard)).toBe('suspicion');
    guard.pursuit = { last: g.pos, lost: 0, reaction: .2, grip: 0, checking: 0 };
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
  g.diagnosticLeft = 2.4 * pace;
  g.note('Лазеры отключены на 8 с', 'terminal');
  expect(message(g, 'full', true, false)).toBe('');
  expect(diagnosticLabel(g)).toBe('Лазеры · 3 с');
  g.parcel = { kind: 'ren' };
  expect(diagnosticLabel(g)).toBe('Проверка · 3 с');
  g.diagnosticLeft = 0;
  expect(diagnosticLabel(g)).toBe('');
});

it('distinguishes a missing card, a busy threshold, a scan and an open vault', () => {
  const g = new Game();
  g.started = true;
  g.pos = pt(2, 3);
  g.guard = pt(5, 5);
  expect(readerState(g, '09')).toBe('locked');
  g.interact('door');
  expect(g.response).toMatchObject({ target: '09', state: 'denied', caption: 'Нужен №09' });
  expect(message(g, 'full', true, false)).toBe('');
  g.hasCard = true;
  expect(readerState(g, '09')).toBe('ready');
  g.guard = pt(2, 2.5);
  expect(readerState(g, '09')).toBe('blocked');
  expect(g.use('door')).toBe(false);
  expect(g.response?.state).toBe('blocked');
  g.guard = pt(5, 5);
  expect(g.use('door')).toBe(true);
  expect(g.response).toMatchObject({ target: '09', state: 'accepted' });
  expect(readerState(g, '09')).toBe('open');
  expect(g.sensorsArmed).toBe(false);
  expect(g.use('door')).toBe(true);
  expect(readerState(g, '09')).toBe('ready');
  g.doorLocked = true;
  expect(readerState(g, '09')).toBe('locked');
});

it('shows a watched exit separately from a blocked exit and still checks entry on an open door', () => {
  const g = new Game();
  g.startBayPractice();
  g.hasTen = false;
  g.guard = pt(5, 1);
  expect(readerState(g, '10')).toBe('watched');
  g.guard = receivingDoor.hall;
  expect(readerState(g, '10')).toBe('blocked');
  g.approachReceiving();
  g.tick(1 / 60);
  expect(g.response).toMatchObject({ target: '10', state: 'blocked' });
  expect(g.inReceiving).toBe(true);
  g.guard = pt(5, 1);
  g.approachReceiving();
  g.tick(1 / 60);
  expect(g.inReceiving).toBe(false);
  expect(g.response).toMatchObject({ target: '10', state: 'accepted', inside: false });
  g.advanceFrame(g.doorDuration);
  expect(g.watch!.aperture(g.time)).toBeGreaterThan(0);
  expect(readerState(g, '10')).toBe('locked');
  g.approachReceiving();
  g.tick(1 / 60);
  expect(g.response).toMatchObject({ target: '10', state: 'denied', caption: 'Нужен №10' });
});

it('confirms the spare pass at the cabinet only once it has been collected', () => {
  const g = new Game();
  g.startBayPractice();
  g.pos = spareCard;
  g.collectSpare();
  g.tick(1 / 60);
  expect(g.response).toBeUndefined();
  g.advanceFrame(.8 * pace);
  expect(g.response).toMatchObject({ target: 'cabinet', state: 'accepted', inside: true });
  expect(g.hasCard && g.guardHasCard).toBe(true);
  expect(message(g, 'full', true, false)).toBe('');
});
