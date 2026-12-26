import { createShiftRen } from '../../../src/pages/shift/runtime/ren';
import { expect, it } from 'vitest';
import { Game, fixtures, items, pt, type Item } from '../../../src/entities/shift';
import type { ShiftSession } from '../../../src/pages/shift/runtime/session';
import { hitsCart } from '../../../src/pages/shift/projection';
import { previewTap } from '../../../src/pages/shift/runtime/intent';
import { createTap, type Picking } from '../../../src/pages/shift/runtime/tap';

function scene(id?: Item, room: 'hall' | 'bay' = 'hall') {
  const game = new Game();
  if (room === 'bay') game.startBayPractice();
  else game.start();
  const view: Picking = {
    camera: { s: .2, contains: () => true } as unknown as Picking['camera'],
    screen: p => pt(p.x * 100, p.y * 100),
    floor: p => p,
    hit: () => id,
    hitGuard: () => false,
    hitsReceiving: () => false,
    hitsVaultReader: () => false,
  };
  const state: Pick<ShiftSession, 'game' | 'paused' | 'aim' | 'choice' | 'inspection' | 'inspectPass'> = { game, paused: false, aim: '' };
  const tap = createTap(state, view, {} as HTMLElement, () => {}, createShiftRen(state));
  function hold(p = pt(0, 0)) {
    return previewTap(game, view, { p, origin: p, pressedGuard: false }, state.paused);
  }
  return { game, view, state, hold, release: (p = pt(0, 0)) => tap(p, p, false) };
}

it.each([[2, 5, 6, 6], [2, 4, 6, 6]])('previews the actual first turn to (%i,%i) without moving the cart', (x, y, a, b) => {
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
  game.player.go(pt(3, 7));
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
  view.hit = (_, p) => hitsCart(p, base, scale) ? 'cart' : undefined;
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
  view.hitGuard = () => 'patrol';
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

it.each([[3, 7], [2, 6]])('walks to reachable floor (%i,%i) behind the lift stack on a short tap', (x, y) => {
  const { game, view, state, hold, release } = scene();
  const cell = pt(x, y);
  view.hit = () => null;
  view.floor = () => cell;
  const p = view.screen(game.props.cart);
  const steps = game.player.planWalk(cell);
  expect(steps?.at(-1)).toEqual(cell);
  expect(hold(p)?.steps).toEqual(steps);
  release(p);
  expect(state.choice).toBeUndefined();
  expect(game.player.route).toEqual(steps);
  expect(game.props.cartMoved).toBe(false);
});

it.each([[4, 8], [-3, 1]])('preserves the current order over blocked floor (%i,%i) behind scenery', (x, y) => {
  const { game, view, state, hold, release } = scene();
  game.actions.interact('radio');
  const route = [...game.player.route];
  const order = game.player.queued;
  view.hit = () => null;
  view.floor = () => pt(x, y);
  const p = view.screen(game.props.cart);
  expect(hold(p)).toBeUndefined();
  release(p);
  expect(state.choice).toBeUndefined();
  expect(game.player.route).toEqual(route);
  expect(game.player.queued).toBe(order);
});

it('routes to the lift even inside the stop radius while pursued', () => {
  const { game, view, state, release } = scene();
  game.player.relocate(pt(5, 7));
  game.player.go(pt(4, 7));
  game.patrolGuard.pursuit = { last: game.player.pos, lost: 0, reaction: .2, grip: 0, checking: 0 };
  view.floor = () => pt(7, 7);
  release(view.screen(game.player.pos, 1));
  expect(state.choice).toBeUndefined();
  expect(game.player.route.at(-1)).toEqual(pt(7, 7));
  expect(game.player.queued).toBeUndefined();
});

it('switches from the lock to the highlighted guard without starting the approach', () => {
  const { game, view, state, release } = scene('door');
  release();
  expect(state.choice?.id).toBe('door');
  view.hitGuard = () => 'patrol';
  release();
  expect(state.choice).toMatchObject({ room: 'guard', id: 'patrol' });
  expect(game.player.route).toEqual([]);
  expect(game.player.quiet).toBe(true);
  expect(game.theft.pending).toBe(false);
});

it('checks door 10 from a distance without queueing a walk or crossing', () => {
  const { game, view, hold } = scene();
  view.hitsReceiving = () => true;
  expect(hold()).toEqual({ label: 'Нужен №10', target: '10', blocked: true });
  const start = game.player.pos;
  game.transfer.approach();
  expect(game.events.response).toMatchObject({ target: '10', state: 'denied', caption: 'Нужен №10' });
  expect(game.player.route).toEqual([]);
  expect(game.door10.crossingRequested).toBe(false);
  expect(game.player.pos).toEqual(start);
  game.door10.collectPass();
  expect(hold()?.label).toBe('В приёмку');
  game.transfer.approach();
  expect(game.player.route.at(-1)).toEqual(game.door10.landing);
  expect(game.door10.crossingRequested).toBe(true);
});

it('leaves a walk already in progress intact when checking a locked receiving door', () => {
  const { game } = scene();
  game.player.go(pt(5, 7));
  const before = [...game.player.route];
  expect(before.length).toBeGreaterThan(0);
  game.transfer.approach(true);
  expect(game.player.route).toEqual(before);
  expect(game.door10.crossingRequested).toBe(false);
});

it('links locks to both guards before launch without issuing orders', () => {
  const { view, state } = scene('case');
  const g = state.game = new Game();
  const detail = {} as HTMLElement;
  let item: Item = 'case';
  view.hit = () => item;
  const tap = createTap(state, view, detail, () => {}, createShiftRen(state));
  const p = pt(200, 300);
  tap(p, p, false);
  expect(detail.textContent).toContain('№09');
  for (const [id, pass] of [['patrol', '09'], ['watch', '10']] as const) {
    view.hitGuard = () => id;
    tap(p, p, false);
    expect(detail.textContent).toContain('№' + pass);
    expect(detail.textContent).toContain('со спины');
    expect(state.inspectPass).toBe(pass);
    expect(state.inspection?.guard).toBe(id);
    expect(state.inspection?.detail).toContain('со спины');
    expect(state.choice).toBeUndefined();
  }
  view.hitGuard = () => false;
  item = 'cart';
  tap(p, p, false);
  expect(detail.textContent).toContain('В вылазке');
  expect(state.inspection?.detail).toContain('5 с');
  expect(state.inspection?.guard).toBeUndefined();
  expect(state.inspectPass).toBeUndefined();
  expect(g.started || g.props.cartMoved || g.theft.pending).toBe(false);
  expect(g.player.route).toEqual([]);
});

it('keeps the locker closed until an action or an actual walk is confirmed', () => {
  const { game: g, release, state, view } = scene('cart');
  g.player.relocate(pt(1, 4));
  g.player.toggleHiding();
  release(pt(3, 5));
  expect(state.choice?.id).toBe('cart');
  expect(g.player.hidden).toBe(true);
  expect(g.player.queued).toBeUndefined();
  release();
  expect(state.choice).toBeUndefined();
  expect(g.player.hidden).toBe(true);
  view.hit = () => undefined;
  release(pt(1, 5));
  expect(g.player.hidden).toBe(false);
  expect(g.player.route.at(-1)).toEqual(pt(1, 5));
  expect(g.props.cartMoved).toBe(false);
});

it.each(['cart', 'light'] as const)('previews the correct rack exit for %s without leaving', id => {
  const { game: g, release, state } = scene(id);
  g.player.relocate(pt(8, 4));
  g.patrolGuard.pos = pt(1, 2);
  g.patrolGuard.wait = 10;
  g.actions.interact('tunnel');
  g.passages.holdTunnel();
  for (let i = 0; i < 120; i++) g.tick(1 / 60);
  expect(g.passages.waitingInside).toBe(true);
  release(g.targets.at(id));
  expect(state.choice?.id).toBe(id);
  const steps = g.actions.planInteraction(id, false)?.steps;
  expect(steps?.[0]).toEqual(pt(8, id === 'cart' ? 4 : 2));
  expect(g.passages.waitingInside).toBe(true);
  expect(g.player.queued).toBeUndefined();
  release();
  expect(g.passages.waitingInside).toBe(true);
  fixtures[id].activate(g, false);
  expect(g.passages.waitingInside).toBe(false);
  expect(g.player.route).toEqual(steps);
  expect(g.player.queued?.id).toBe(id);
});

it('does not queue a push when tapping during a crossing', () => {
  const { game: g, release, state } = scene('cart');
  g.player.relocate(pt(8, 4));
  g.actions.interact('tunnel');
  expect(g.passages.transit?.id).toBe('tunnel');
  release();
  expect(state.choice).toBeUndefined();
  expect(g.player.queued).toBeUndefined();
  expect(g.props.cartMoved).toBe(false);
});

it('orders the K17 pickup directly with pass 09 and previews the reader first', () => {
  const { game, state, hold, release } = scene('case');
  game.vault.collectCard();
  const preview = hold();
  expect(preview?.target).toBe('case');
  expect(preview?.steps?.at(-1)).toEqual(pt(2, 3));
  expect(game.vault.open).toBe(false);
  release();
  expect(state.choice).toBeUndefined();
  expect(game.player.route).toEqual(preview?.steps);
  expect(game.player.queued).toMatchObject({ id: 'door', collectCase: true });
});

it.each(['missing', 'locked', 'dropped'])('keeps the normal case menu when %s', reason => {
  const { game, state, release } = scene('case');
  if (reason !== 'missing') game.vault.collectCard();
  if (reason === 'locked') game.vault.lockDoor();
  if (reason === 'dropped') game.cargo.parcel = { kind: 'floor', p: pt(2, 4) };
  release();
  expect(state.choice?.id).toBe('case');
  expect(game.player.queued).toBeUndefined();
});
