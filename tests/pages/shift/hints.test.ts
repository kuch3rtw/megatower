import { expect, it } from 'vitest';
import { Game, pt } from '../../../src/pages/shift/game';
import { contextItem, objective, message, resultText, shows, type HintMode } from '../../../src/pages/shift/hints';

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
  g.parcel = { kind: 'ren' };
  g.hasTen = true;
  g.route = [pt(3, 7)];
  const read = () => modes.map(mode => message(g, mode, true, false));
  g.note('A', 'advice');
  expect(read()).toEqual(['A', '', '']);
  g.note('A', 'feedback', 'B');
  expect(read()).toEqual(['A', 'B', '']);
  g.report = 'На помощь!';
  g.reportUntil = 1;
  expect(read()).toEqual(['', '', '']); // The local guard speaks in the scene.
  g.inRelay = true;
  expect(read()).toEqual(modes.map(() => g.report));
  g.time = g.until;
  expect(read()).toEqual(['', '', '']);
  expect(g.route).toEqual([pt(3, 7)]);
  expect(g.hasTen && g.cargo).toBe(true);
  g.note('A', 'system');
  expect(read()).toEqual(['A', 'A', 'A']);
  g.msg = '';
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
  g.hasCard = true;
  expect(contextItem(g, 'door')).toBe('door');
  expect(objective(g, 'full')).toContain('Приложи');
  for (const mode of modes.slice(1)) expect(objective(g, mode)).toBe('Забери кейс К-17');
  g.diagnosticLeft = 3;
  for (const mode of modes) expect(objective(g, mode)).toBe('Забери кейс К-17');
  g.focus = 'light';
  expect(contextItem(g, 'door')).toBe('light');
});

it('preserves the theft window and inventory when cycling modes', () => {
  const g = new Game();
  g.started = g.quiet = true;
  g.interact('tunnel');
  for (let i = 0; i < 800 && (g.route.length || g.transit || g.queued); i++) g.tick(1 / 60);
  g.advanceFrame(.51);
  for (const mode of modes) {
    objective(g, mode);
    message(g, mode, true, false);
    expect(g.watch!.canSteal(g)).toBe(true);
  }
  g.watch!.steal(g);
  expect(modes.map(mode => message(g, mode, true, false))).toEqual(['', '', '']);
  expect(g.response).toMatchObject({ target: 'ren', state: 'accepted', caption: '+ №10' });
  expect(g.hasTen).toBe(true);
});

it('stops suggesting the cart after a push but keeps explicit selection available', () => {
  const g = new Game();
  g.started = true;
  g.pos = pt(3, 5);
  g.cart = pt(4, 5);
  expect(g.available).toContain('cart');
  expect(contextItem(g)).not.toBe('cart');
  g.focus = 'cart';
  expect(contextItem(g)).toBe('cart');
});
