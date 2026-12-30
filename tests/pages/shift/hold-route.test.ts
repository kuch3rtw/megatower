import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Game, pt } from '../../../src/entities/shift';
import { bindGestures } from '../../../src/pages/shift/runtime/gestures';
import { createShiftRen } from '../../../src/pages/shift/runtime/ren';
import type { View } from '../../../src/pages/shift/runtime/session';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

function scene(paused = false, overlap: 'lift' | 'cart' | 'guard' | undefined = undefined, zoom = 1.55) {
  const canvas = Object.assign(new EventTarget(), { setPointerCapture() {} }) as unknown as HTMLCanvasElement;
  const game = new Game();
  game.start();
  const state = { game, paused, aim: '' as const };
  const controls = createShiftRen(state);
  const pan = vi.fn(), tap = vi.fn(), move = vi.fn(controls.move);
  const view = {
    camera: { s: .2, zoom, pan, contains: () => true } as unknown as View['camera'],
    hitRen: () => false, hit: () => overlap === 'guard' ? undefined : overlap, hitGuard: () => overlap === 'guard' ? 'patrol' as const : false as const,
    hitsVaultReader: () => false, hitsReceiving: () => false,
    screen: () => pt(500, 500), floor: (p: { x: number }) => pt(p.x / 10, 6),
  };
  const gestures = bindGestures(canvas, state, view, {
    invalidate: vi.fn(), sync: vi.fn(), tap, move, ren: vi.fn(), pressSelf: controls.pressSelf,
  }, new AbortController().signal);
  function send(type: string, x = 60, pointerId = 1) {
    canvas.dispatchEvent(Object.assign(new Event(type), { pointerId, button: 0, clientX: x, clientY: 20 }));
  }
  return { gestures, send, game, state, pan, move, tap, view };
}

it('slides the preview without moving Ren or panning, then commits the release cell once', () => {
  const { gestures, send, game, move, tap, pan } = scene();
  game.player.walk(pt(2, 5));
  const route = [...game.player.route];
  send('pointerdown');
  vi.advanceTimersByTime(249);
  expect(gestures.selection).toBeUndefined();
  vi.advanceTimersByTime(1);
  expect(gestures.selection?.cell).toEqual(pt(6, 6));
  send('pointermove', 20);
  expect(gestures.selection?.steps?.at(-1)).toEqual(pt(2, 6));
  expect(game.player.route).toEqual(route);
  expect(pan).not.toHaveBeenCalled();
  send('pointerup', 40);
  expect(gestures.selection).toBeUndefined();
  expect(move).toHaveBeenCalledTimes(1);
  expect(game.player.route.at(-1)).toEqual(pt(4, 6));
  expect(tap).not.toHaveBeenCalled();
});

it.each(['pointercancel', 'lostpointercapture', 'pinch', 'blocked'])('keeps the existing walk on %s', reason => {
  const { gestures, send, game, move, tap } = scene();
  game.player.walk(pt(2, 5));
  const route = [...game.player.route];
  send('pointerdown');
  vi.advanceTimersByTime(350);
  expect(gestures.selection).toBeDefined();
  if (reason === 'pinch') send('pointerdown', 40, 2);
  else if (reason === 'blocked') {
    send('pointermove', 900);
    expect(gestures.selection?.blocked).toBe(true);
  } else send(reason);
  send('pointerup', 900);
  expect(gestures.selection).toBeUndefined();
  expect(game.player.route).toEqual(route);
  expect(move).not.toHaveBeenCalled();
  expect(tap).not.toHaveBeenCalled();
});

it('preserves fast taps and swipes before the hold threshold', () => {
  const { gestures, send, tap, pan } = scene();
  send('pointerdown');
  vi.advanceTimersByTime(100);
  send('pointerup');
  expect(tap).toHaveBeenCalledTimes(1);
  send('pointerdown');
  send('pointermove', 20);
  vi.advanceTimersByTime(500);
  expect(gestures.selection).toBeUndefined();
  expect(pan).toHaveBeenCalledTimes(1);
  send('pointerup', 20);
  expect(tap).toHaveBeenCalledTimes(1);
});

it('keeps manual pause and appends the previewed leg', () => {
  const { gestures, send, game, state } = scene(true);
  game.player.walk(pt(2, 5));
  send('pointerdown');
  vi.advanceTimersByTime(400);
  const steps = gestures.selection?.steps;
  expect(steps).toContainEqual(pt(2, 5));
  send('pointerup');
  expect(state.paused).toBe(true);
  expect(game.player.route).toEqual(steps);
});

it('allows a hold on reachable floor inside the lift touch margin while preserving short taps', () => {
  const { gestures, send, tap, move, game } = scene(false, 'lift');
  send('pointerdown');
  send('pointerup');
  expect(tap).toHaveBeenCalledTimes(1);
  send('pointerdown');
  vi.advanceTimersByTime(350);
  expect(gestures.selection?.cell).toEqual(pt(6, 6));
  send('pointermove', 20);
  send('pointerup', 20);
  expect(move).toHaveBeenCalledWith(pt(2, 6), game.player.route);
  expect(tap).toHaveBeenCalledTimes(1);
});

it.each(['cart', 'guard'] as const)('slides through a %s hit area to the floor behind the cart on ascent', overlap => {
  const { gestures, send, game, move, tap, view } = scene(false, overlap, 1);
  game.lift.board();
  view.floor = p => p.x === 30 ? pt(5, 5) : pt(2, 4);
  send('pointerdown', 30);
  send('pointermove', 39);
  vi.advanceTimersByTime(250);
  expect(gestures.selection?.cell).toEqual(pt(2, 4));
  send('pointermove', 30);
  expect(gestures.selection).toMatchObject({ blocked: true, cursor: pt(5, 5) });
  send('pointermove', 20);
  expect(gestures.selection?.steps?.at(-1)).toEqual(pt(2, 4));
  send('pointerup', 20);
  expect(game.lift.ascending).toBe(true);
  expect(move).toHaveBeenCalledWith(pt(2, 4), game.player.route);
  expect(game.player.route.at(-1)).toEqual(pt(2, 4));
  expect(game.props.cartMoved).toBe(false);
  expect(tap).not.toHaveBeenCalled();
});

it.each([false, true])('changes the approach to the same target without tracing waypoints (pause %s)', paused => {
  const { gestures, send, game, view } = scene(paused);
  game.player.pos = pt(5, 6);
  if (paused) game.player.walk(pt(4, 6));
  const target = pt(2, 5);
  const cells = [target, pt(1, 7), pt(2, 6), pt(3, 5)];
  view.floor = p => cells[p.x];
  send('pointerdown', 0);
  vi.advanceTimersByTime(310);
  const direct = game.player.planWalk(target, paused)!;
  expect(gestures.selection?.steps).toEqual(direct);
  expect(direct.at(-2)).toEqual(cells[3]);
  send('pointermove', 1);
  send('pointermove', 2);
  send('pointermove', 0);
  const detour = gestures.selection?.steps!;
  expect(detour.slice(-2)).toEqual([cells[2], target]);
  expect(detour.length).toBeGreaterThan(direct.length);
  expect(detour).not.toContainEqual(cells[1]);
  expect(detour.slice(0, -1)).not.toContainEqual(target);
  expect(game.player.route).toEqual(paused ? [pt(4, 6)] : []);
  send('pointermove', 3);
  send('pointermove', 0);
  expect(gestures.selection?.steps).toEqual(direct);
  send('pointermove', 2);
  send('pointerup', 0);
  expect(game.player.route).toEqual(detour);
});
