import { createShiftRen } from '../../../src/pages/shift/runtime/ren';
import { expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Game, fixed, pt, relay } from '../../../src/entities/shift';
import { Context, contextView } from '../../../src/pages/shift/ui/Context';
import { dispatchContext } from '../../../src/pages/shift/ui/context/dispatch';
import { selectContext } from '../../../src/pages/shift/ui/context/select';
import type { ContextInput } from '../../../src/pages/shift/ui/context/panel';

function setup() {
  const g = new Game();
  g.started = true;
  const input: ContextInput = { g, paused: false, aim: '', guide: false, hintMode: 'full' };
  const controls = { g, ren: createShiftRen({ game: g, paused: false, aim: '' }), reset: vi.fn(), clearAim: vi.fn(), openMap: vi.fn() };
  return { g, input, controls };
}

it('retains the snapshot across frames but distinguishes walking from direct use with the same label', () => {
  const { g, input, controls } = setup();
  g.player.focus = 'radio';
  const far = selectContext(input);
  g.time += 0.1;
  expect(selectContext(input, far)).toBe(far);
  expect(far.buttons[0].command).toEqual({ kind: 'activate', id: 'radio' });
  g.player.pos = pt(fixed.radio.x + 1, fixed.radio.y);
  const close = selectContext(input, far);
  expect(close.buttons[0].label).toBe(far.buttons[0].label);
  expect(close.buttons[0].command).toEqual({ kind: 'use', id: 'radio' });
  const use = vi.spyOn(g.actions, 'use');
  dispatchContext(close.buttons[0].command, controls);
  expect(use).toHaveBeenCalledWith('radio');
});

it('prioritizes pause and lets the player cancel an interaction without cancelling the walk', () => {
  const { g, input, controls } = setup();
  g.actions.interact('radio');
  const route = [...g.player.route];
  expect(route.length).toBeGreaterThan(0);
  const paused = selectContext({ ...input, paused: true });
  expect(paused.description?.name).toBe('Пауза');
  expect(paused.buttons.map(b => b.command)).toEqual(['resetIntent', 'setup']);
  const walk = selectContext(input, paused);
  expect(walk.buttons[0].command).toBe('walkOnly');
  dispatchContext(walk.buttons[0].command, controls);
  expect(g.player.queued).toBeUndefined();
  expect(g.player.route).toEqual(route);
});

it('removes a stale button when diagnostics intentionally clear the row', () => {
  const { g, input } = setup();
  g.player.focus = 'computer';
  const before = selectContext(input);
  expect(before.buttons.length).toBeGreaterThan(0);
  g.security.diagnosticLeft = 1;
  const after = selectContext(input, before);
  expect(after.buttons).toEqual([]);
  expect(after.description).toBeUndefined();
});

it('renders a ventilation command and sends it to the active session', () => {
  const { g, input, controls } = setup();
  g.started = false;
  g.startVentPractice();
  g.player.pos = relay.wires;
  const panel = selectContext(input);
  expect(panel.buttons[0].command).toEqual({ kind: 'vent', id: 'wires' });
  try {
    contextView.publish({ panel, urgent: false, dispatch: vi.fn() });
    const markup = renderToStaticMarkup(createElement(Context));
    expect(markup).toContain('Перерезать');
    expect(markup).toContain('class="primary"');
    dispatchContext(panel.buttons[0].command, controls);
    expect(g.ventilation.order).toBe('wires');
    g.tick(1 / 60);
    expect(g.devices.cutting).toBe(true);
  } finally {
    contextView.publish({});
  }
});

it('mutes unrelated suggestions during a goal cue without hiding direct selections or stop', () => {
  const { g, input } = setup();
  input.priority = '09';
  input.hint = 'cart';
  expect(selectContext(input).description).toBeUndefined();
  g.player.focus = 'cart';
  expect(selectContext(input).description?.name).toBe('Грузовая платформа');
  g.player.focus = undefined;
  g.player.go(pt(6, 6), false);
  expect(selectContext(input).buttons.some(b => b.command === 'stop')).toBe(true);
});

it('keeps the same resumable walk when stopping from the panel or the character', () => {
  const { g, input, controls } = setup();
  controls.ren.move(pt(2, 5));
  const stop = selectContext(input).buttons.find(button => button.label === 'Стоп')!;
  dispatchContext(stop.command, controls);
  expect(g.player.route).toHaveLength(0);
  expect(g.player.canResume).toBe(true);
  controls.ren.resume();
  expect(g.player.route.length).toBeGreaterThan(0);
});
