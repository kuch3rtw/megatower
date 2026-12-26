import { afterEach, expect, it, vi } from 'vitest';
import { Game, fixtures, pt, relay } from '../../../src/entities/shift';
import { bindCommands } from '../../../src/pages/shift/runtime/commands';
import { bindLifecycle } from '../../../src/pages/shift/runtime/lifecycle';
import { ShiftSession } from '../../../src/pages/shift/runtime/session';

afterEach(() => vi.unstubAllGlobals());

function setup() {
  const buttons = {
    'arc-walk': new EventTarget(), 'arc-hide': new EventTarget(), 'arc-use': new EventTarget(), 'arc-dismiss': new EventTarget(),
    start: new EventTarget(), 'return-deck': new EventTarget(), drop: new EventTarget(), steal: new EventTarget(),
  };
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
  expect(state.game.player.quiet).toBe(false);
  expect(first.player.quiet).toBe(true);
  events.abort();
});

it('only executes an explicit cart choice once and forgets it on reset', () => {
  const { buttons, state, actions } = setup();
  const events = new AbortController();
  bindCommands(state, actions, events.signal);
  const g = state.game;
  g.start();
  const choice = { room: 'hall' as const, id: 'cart' as const, cell: { x: 2, y: 4 }, position: g.props.cart, offset: { x: 0, y: 0 } };
  state.choice = choice;
  buttons['arc-dismiss'].dispatchEvent(new Event('click'));
  buttons['arc-walk'].dispatchEvent(new Event('click'));
  expect(g.player.route).toEqual([]);
  state.choice = choice;
  buttons['arc-walk'].dispatchEvent(new Event('click'));
  expect(g.player.route.at(-1)).toEqual(choice.cell);
  buttons['arc-use'].dispatchEvent(new Event('click'));
  expect(g.player.queued).toBeUndefined();
  state.choice = choice;
  buttons['arc-use'].dispatchEvent(new Event('click'));
  expect(g.player.queued?.id).toBe('cart');
  state.choice = choice;
  state.begin(new Game(), true);
  expect(state.choice).toBeUndefined();
  events.abort();
});

it('drops a pending choice if its target moved before confirmation', () => {
  const { buttons, state, actions } = setup();
  const events = new AbortController();
  bindCommands(state, actions, events.signal);
  const g = state.game;
  g.start();
  state.choice = { room: 'hall', id: 'cart', cell: { x: 2, y: 4 }, position: g.props.cart, offset: { x: 0, y: 0 } };
  g.props.cart = { x: 4, y: 5 };
  buttons['arc-use'].dispatchEvent(new Event('click'));
  expect(g.player.queued).toBeUndefined();
  expect(g.player.route).toEqual([]);
  expect(state.choice).toBeUndefined();
  events.abort();
});

it.each(['bay', 'vent'] as const)('separates walking from the selected action in %s', room => {
  const { buttons, state, actions } = setup();
  const events = new AbortController();
  bindCommands(state, actions, events.signal);
  const g = state.game;
  if (room === 'bay') g.startBayPractice();
  else g.startVentPractice();
  const cell = room === 'bay' ? fixtures.purge.def.at(g) : relay.tools;
  const anchor = { cell, position: cell, offset: pt(0, 0) };
  const choice = room === 'bay' ? { ...anchor, room, id: 'purge' } as const : { ...anchor, room, id: 'tools' } as const;
  state.choice = choice;
  buttons['arc-walk'].dispatchEvent(new Event('click'));
  expect(g.player.route.at(-1)).toEqual(cell);
  expect(g.bay.order).toBeUndefined();
  expect(g.ventilation.order).toBeUndefined();
  state.choice = choice;
  buttons['arc-use'].dispatchEvent(new Event('click'));
  expect(room === 'bay' ? g.bay.order : g.ventilation.order).toBe(choice.id);
  expect(state.choice).toBeUndefined();
  events.abort();
});

it.each(['arc-walk','arc-hide','arc-use'] as const)('executes the chosen tunnel action from a distance: %s', button => {
  const { buttons, state, actions } = setup();
  const events = new AbortController();
  bindCommands(state, actions, events.signal);
  const g = state.game;
  g.start();
  g.watch!.inside = true;
  g.patrolGuard.pos = pt(1,2);
  g.patrolGuard.wait = 20;
  // A tap on the upper edge can project onto an unrelated floor tile.
  state.choice = {room:'hall', id:'tunnel', cell:pt(5,3), position:pt(8, 3), offset:pt(0,0)};
  buttons[button].dispatchEvent(new Event('click'));
  expect(g.player.route.at(-1)).toEqual(pt(8, 4));
  g.advanceFrame(5);
  expect(g.passages.waitingInside).toBe(button === 'arc-hide');
  expect(g.player.pos.y).toBeCloseTo(button === 'arc-walk' ? 4 : button === 'arc-use' ? 2 : 3, 1);
  events.abort();
});
