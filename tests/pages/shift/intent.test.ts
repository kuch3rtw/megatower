import { expect, it } from 'vitest';
import { Game, fixtures, items, pt, type Item } from '../../../src/entities/shift';
import type { ShiftSession } from '../../../src/pages/shift/runtime/session';
import { previewTap } from '../../../src/pages/shift/runtime/intent';
import { createTap, type Picking } from '../../../src/pages/shift/runtime/tap';

function scene(id?: Item, room: 'hall' | 'bay' = 'hall') {
  const game = new Game();
  if (room === 'bay') game.startBayPractice();
  else game.start();
  const view: Picking = {
    camera: { s: .2 } as Picking['camera'],
    screen: p => pt(p.x * 100, p.y * 100),
    floor: p => p,
    hit: () => id,
    hitsCard: () => false,
    hitsReceiving: () => false,
    hitsVaultReader: () => false,
  };
  const state: Pick<ShiftSession, 'game' | 'paused' | 'aim' | 'choice'> = { game, paused: false, aim: '' };
  const tap = createTap(state, view, {} as HTMLElement, () => {}, () => {});
  function hold(p = pt(0, 0)) {
    return previewTap(game, view, { p, origin: p, pressedCard: false }, state.paused);
  }
  return { game, view, state, hold, release: (p = pt(0, 0)) => tap(p, p, false) };
}

it.each([[2, 5, 5, 7], [2, 4, 6, 6]])('previews the actual first turn to (%i,%i) without moving the cart', (x, y, a, b) => {
  const { game, hold, release } = scene();
  const cell = pt(x, y);
  const plan = hold(cell);
  expect(plan?.steps?.[0]).toEqual(pt(a, b));
  expect(plan?.steps?.at(-1)).toEqual(cell);
  expect(game.player.route).toEqual([]);
  release(cell);
  expect(game.player.route).toEqual(plan?.steps);
  expect(game.player.queued).toBeUndefined();
  expect(game.props.cartMoved).toBe(false);
});

it('keeps the previous order intact when tapping the cart grip', () => {
  const { game, hold, release, state } = scene('cart');
  game.actions.interact('radio');
  const previous = game.player.queued;
  const route = [...game.player.route];
  const plan = hold();
  expect(plan?.target).toBe('cart');
  expect(game.player.queued).toBe(previous);
  expect(game.player.route).toEqual(route);
  expect(game.props.cartMoved).toBe(false);
  release();
  expect(state.choice?.id).toBe('cart');
  expect(game.player.queued).toBe(previous);
  expect(game.player.route).toEqual(route);
});

it('shows the reader for a locked case without stealing the ongoing walk or emitting feedback', () => {
  const { game, hold, release } = scene('case');
  game.player.go(pt(2, 5));
  const route = [...game.player.route];
  expect(hold()).toMatchObject({ target: 'door', blocked: true });
  expect(game.security.entryHintUntil).toBe(0);
  release();
  expect(game.player.route).toEqual(route);
  expect(game.security.entryHintUntil).toBe(0);
});

it('appends a paused walk and updates the preview when the plan changes', () => {
  const { game, hold, release, state } = scene();
  state.paused = true;
  game.player.go(pt(2, 5));
  const to = pt(2, 4);
  const plan = hold(to);
  expect(plan?.steps?.[0]).toEqual(pt(5, 7));
  release(to);
  expect(game.player.route).toEqual(plan?.steps);
  game.player.stop();
  expect(hold(to)?.steps?.[0]).toEqual(pt(6, 6));
});

it.each([.159, .258, .52])('keeps projected floor taps on the load pending at scale %f', scale => {
  const { game, view, state, hold, release } = scene();
  view.camera.s = scale;
  const base = view.screen(game.props.cart);
  const cell = pt(2, 4);
  view.floor = () => cell;
  for (const height of [96, 192]) {
    const p = pt(base.x, base.y - height * scale);
    expect(hold(p)?.target).toEqual('cart');
    release(p);
    expect(state.choice?.cell).toEqual(cell);
    expect(game.player.route).toEqual([]);
    expect(game.player.queued).toBeUndefined();
    expect(game.props.cartMoved).toBe(false);
    release(p);
    expect(state.choice).toBeUndefined();
  }
  view.floor = () => pt(2, 5);
  release(pt(base.x - 150 * scale, base.y));
  expect(state.choice).toBeUndefined();
  expect(game.player.route.at(-1)).toEqual(pt(2, 5));
});

it('requires confirmation for both load and chassis', () => {
  const { game, view, state, release } = scene('cart');
  const base = view.screen(game.props.cart);
  view.floor = () => pt(2, 4);
  release(pt(base.x - 65 * view.camera.s, base.y - 175 * view.camera.s));
  expect(state.choice).toBeDefined();
  expect(game.player.route).toEqual([]);
  release(base);
  expect(state.choice).toBeUndefined();
  release(base);
  expect(state.choice?.id).toBe('cart');
  expect(game.player.queued).toBeUndefined();
});

it.each(items)('opens a choice for %s without starting an approach, then dismisses on outside tap', id => {
  const { state, game, view, release } = scene(id);
  const cell = pt(2, 4);
  release(cell);
  expect(state.choice).toMatchObject({ id, cell });
  expect(game.player.route).toEqual([]);
  expect(game.player.queued).toBeUndefined();
  view.hit = () => undefined;
  release(pt(2, 5));
  expect(state.choice).toBeUndefined();
  expect(game.player.route).toEqual([]);
  release(pt(2, 5));
  expect(game.player.route.at(-1)).toEqual(pt(2, 5));
});

it('preserves reader priority over theft and opens the receiving door menu separately', () => {
  const { state, game, view, release } = scene();
  view.hitsCard = () => true;
  view.hitsVaultReader = () => true;
  release();
  expect(state.choice?.id).toBe('door');
  release();
  view.hitsVaultReader = () => false;
  view.hitsReceiving = () => true;
  release();
  expect(state.choice?.id).toBe('10');
  expect(game.player.route).toEqual([]);
});

it.each([[-3, 1], [-2, 2], [-1, 3]])('offers a walk up to the locker when its sprite projects onto (%i,%i)', (x, y) => {
  const { state, game, release } = scene('locker');
  const projected = pt(x, y);
  expect(game.player.planWalk(projected)).toBeUndefined();
  release(projected);
  const destination = state.choice!.cell;
  expect(game.targets.near('locker', destination)).toBe(true);
  expect(game.player.planWalk(destination)?.length).toBeGreaterThan(0);
  expect(game.player.route).toEqual([]);
  expect(game.player.queued).toBeUndefined();
});

it('keeps an accessible floor cell even when the locker approach is elsewhere', () => {
  const { state, game, release } = scene('locker');
  const floor = pt(2, 5);
  expect(game.targets.near('locker', floor)).toBe(false);
  release(floor);
  expect(state.choice?.cell).toEqual(floor);
});

it.each(['purge', 'relay', 'cache', 'belt', 'cabinet', 'duct'] as const)(
  'opens the arc at the receiving panel %s without starting an order', id => {
    const { game, view, state, hold, release } = scene(undefined, 'bay');
    game.ventilation.ductKnown = true;
    const def = fixtures[id].def;
    const p = view.screen(def.mount!.p, def.mount!.height);
    const cell = def.at(game);
    expect(hold(p)?.steps?.at(-1)).toEqual(cell);
    release(p);
    expect(state.choice).toMatchObject({ room: 'bay', id, cell });
    expect(game.player.route).toEqual([]);
    expect(game.bay.order).toBeUndefined();
    expect(game.ventilation.order).toBeUndefined();
  },
);
