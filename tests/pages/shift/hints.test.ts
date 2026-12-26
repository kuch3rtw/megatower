import {
  Game, pt, contextItem, objective, message, resultText, shows, type HintMode,
} from '../../../src/entities/shift';
import { expect, it } from 'vitest';

const modes: HintMode[] = ['full', 'minimal', 'off'];

it('keeps actions, speech and system messages available in all modes', () => {
  for (const kind of ['action', 'speech', 'system'] as const)
    expect(modes.map(mode => shows(mode, kind))).toEqual([true, true, true]);
  expect(modes.map(mode => shows(mode, 'feedback'))).toEqual([true, true, false]);
  expect(modes.map(mode => shows(mode, 'advice'))).toEqual([true, false, false]);
});

it('filters by source, respects expiry and leaves the same attempt intact', () => {
  const g = new Game();
  g.started = true;
  g.cargo.parcel = { kind: 'ren' };
  g.door10.hasTen = true;
  g.player.route = [pt(3, 7)];
  const read = () => modes.map(mode => message(g, mode, true, false));
  g.events.note('A', 'advice');
  expect(read()).toEqual(['A', '', '']);
  g.events.note('A', 'feedback', 'B');
  expect(read()).toEqual(['A', 'B', '']);
  g.radio.report = 'На помощь!';
  g.radio.reportUntil = 1;
  expect(read()).toEqual(['', '', '']); // The local guard speaks in the scene.
  g.ventilation.inside = true;
  expect(read()).toEqual(modes.map(() => g.radio.report));
  g.time = g.events.until;
  expect(read()).toEqual(['', '', '']);
  expect(g.player.route).toEqual([pt(3, 7)]);
  expect(g.door10.hasTen && g.cargo.carried).toBe(true);
  g.events.note('A', 'system');
  expect(read()).toEqual(['A', 'A', 'A']);
  g.events.msg = '';
  expect(read()).toEqual(['', '', '']);
});

it('keeps the recorded cause of defeat without giving away another route', () => {
  const g = new Game();
  g.outcome = 'lost';
  g.reason = 'Рэна задержал патрульный';
  expect(resultText(g, 'full')).toContain('Попробуй');
  for (const mode of modes.slice(1)) expect(resultText(g, mode)).toBe(g.reason + '.');
});

it('retains the suggested action while suppressing the tutorial and route instructions', () => {
  const g = new Game();
  g.started = true;
  g.vault.hasCard = true;
  expect(contextItem(g, 'door')).toBe('door');
  expect(objective(g, 'full')).toBe('Карта №09 у тебя');
  for (const mode of modes.slice(1)) expect(objective(g, mode)).toBe('Забери кейс К-17');
  g.security.diagnosticLeft = 3;
  for (const mode of modes) expect(objective(g, mode)).toBe('Забери кейс К-17');
  g.player.focus = 'light';
  expect(contextItem(g, 'door')).toBe('light');
});

it('preserves the theft window and inventory when cycling modes', () => {
  const g = new Game();
  g.started = g.player.quiet = true;
  g.actions.interact('tunnel');
  for (let i = 0; i < 800 && (g.player.route.length || g.passages.transit || g.player.queued); i++) g.tick(1 / 60);
  g.player.go(pt(7, 2));
  g.advanceFrame(.7);
  for (const mode of modes) {
    objective(g, mode);
    message(g, mode, true, false);
    expect(g.watch!.canSteal(g)).toBe(true);
  }
  g.watch!.steal(g);
  expect(modes.map(mode => message(g, mode, true, false))).toEqual(['', '', '']);
  expect(g.events.response).toMatchObject({ target: 'ren', state: 'accepted', caption: '+ №10' });
  expect(g.door10.hasTen).toBe(true);
});

it('stops suggesting the cart after a push but keeps explicit selection available', () => {
  const g = new Game();
  g.started = true;
  g.player.pos = pt(3, 5);
  g.props.cart = pt(4, 5);
  expect(g.targets.available).toContain('cart');
  expect(contextItem(g)).not.toBe('cart');
  g.player.focus = 'cart';
  expect(contextItem(g)).toBe('cart');
});
