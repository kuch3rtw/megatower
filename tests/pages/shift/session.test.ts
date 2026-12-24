import { afterEach, expect, it, vi } from 'vitest';
import { Game } from '../../../src/entities/shift';
import { bindCommands } from '../../../src/pages/shift/runtime/commands';
import { bindLifecycle } from '../../../src/pages/shift/runtime/lifecycle';
import { ShiftSession } from '../../../src/pages/shift/runtime/session';

afterEach(() => vi.unstubAllGlobals());

function setup() {
  const buttons = { start: new EventTarget(), drop: new EventTarget(), steal: new EventTarget() };
  const doc = Object.assign(new EventTarget(), {
    getElementById: (id: keyof typeof buttons) => buttons[id],
  });
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', new EventTarget());
  const state = new ShiftSession({ runs: [], guide: true }, new Game());
  const actions = { sync: vi.fn(), reset: vi.fn(), openMap: vi.fn(), finish: vi.fn() };
  return { buttons, state, actions, doc };
}

it('rebinds start, theft and drop exactly once across unmounts', () => {
  const { buttons, state, actions } = setup();
  const first = new AbortController();
  bindCommands(state, actions, first.signal);
  first.abort();
  const next = new AbortController();
  bindCommands(state, actions, next.signal);
  for (const button of Object.values(buttons)) button.dispatchEvent(new Event('click'));
  expect(actions.reset).toHaveBeenCalledOnce();
  expect(actions.sync).toHaveBeenCalledTimes(2);
  next.abort();
  for (const button of Object.values(buttons)) button.dispatchEvent(new Event('click'));
  expect(actions.reset).toHaveBeenCalledOnce();
  expect(actions.sync).toHaveBeenCalledTimes(2);
});

it('ignores a late preload and visibility events after cleanup', async () => {
  const { state, actions, doc } = setup();
  const events = new AbortController();
  const loop = { start: vi.fn(), stop: vi.fn(), invalidate: vi.fn() };
  const view = { preload: async () => {}, resize: vi.fn() };
  const cancel = vi.fn();
  const loading = bindLifecycle({} as HTMLCanvasElement, state, view, loop,
    { ...actions, cancel, motor: vi.fn() }, events.signal);
  events.abort();
  await loading;
  doc.dispatchEvent(new Event('visibilitychange'));
  expect(state.ready).toBe(false);
  expect(loop.start).not.toHaveBeenCalled();
  expect(loop.stop).toHaveBeenCalledOnce();
  expect(cancel).toHaveBeenCalledOnce();
});

it('keeps preferences but clears pause and aim on restart, and commands use the new mission', () => {
  const { state, actions } = setup();
  const first = state.game;
  const events = new AbortController();
  const commands = bindCommands(state, actions, events.signal);
  state.hintMode = 'minimal';
  state.aim = 'magnet';
  state.paused = true;
  state.begin(new Game(), true, 'vent');
  expect(state.game.ventilation.inside).toBe(true);
  expect(state.aim).toBe('');
  expect(state.paused).toBe(false);
  expect(state.hintMode).toBe('minimal');
  commands.dispatch('quiet');
  expect(state.game.player.quiet).toBe(true);
  expect(first.player.quiet).toBe(false);
  events.abort();
});
