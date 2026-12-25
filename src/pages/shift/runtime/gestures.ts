import { renCommand, type RenCommand } from '../../../shared/ren/tap';
import { dist, fixtures, pt, type Point } from '../../../entities/shift';
import { toolbar } from '../ui/Toolbar';
import type { ShiftSession, View, Sync } from './session';

type Actions = {
  invalidate(): void;
  sync: Sync;
  ren(command: RenCommand, p: Point): void;
  tap(p: Point, origin: Point, pressedGuard: ReturnType<View['hitGuard']>): void;
};

export function bindGestures(canvas: HTMLCanvasElement, state: Pick<ShiftSession, 'game' | 'aim' | 'paused' | 'choice'>,
  { camera, hit, hitRen, hitGuard, screen, floor }: Pick<View, 'camera' | 'hitRen' | 'hit' | 'hitGuard' | 'screen' | 'floor'>,
  { invalidate, sync, tap, ren }: Actions, signal: AbortSignal) {
  const touches = new Map<number, Point>();
  let command: RenCommand | undefined;
  let origin = pt(0, 0),
    pressedGuard: ReturnType<View['hitGuard']> = false,
    moved = false,
    drag = false;
  let throwing = false,
    throwAt: Point | undefined;
  function at(e: PointerEvent) {
    return pt(e.clientX, e.clientY);
  }
  canvas.addEventListener('pointerdown', (e) => {
    const { game: g, paused, aim } = state;
    if (e.button !== 0 || g.door10.progress < 1 || g.ventilation.changingFloor) return;
    invalidate();
    const p = at(e);
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, p);
    origin = p;
    moved = touches.size > 1;
    if (moved) state.choice = undefined;
    // Retain the intended target even if the guard turns or puts the card
    // back between pointerdown and pointerup. Never fall through to the floor.
    command = !moved && !aim && !paused && g.started && !g.locked && !g.lift.ascending &&
      !g.passages.transit && !g.player.hidden && !g.devices.cutting && hitRen(p)
      ? renCommand(!!g.player.route.length) : undefined;
    pressedGuard = !command && !g.ventilation.inside && !moved && !aim && hitGuard(g, p);
    throwAt = undefined;
    throwing =
      !pressedGuard &&
      !moved &&
      !aim &&
      !paused &&
      g.equipment.canThrow &&
      dist(p, screen(g.player.pos, 1)) < Math.max(18, 96 * camera.s);
    drag =
      !command && !g.ventilation.inside && !g.player.hidden && !g.passages.transit && !pressedGuard &&
      !throwing &&
      !moved &&
      !aim &&
      g.started &&
      !g.outcome &&
      hit(g, p) === 'cart';
  }, { signal });
  canvas.addEventListener('pointermove', (e) => {
    const old = touches.get(e.pointerId),
      p = at(e);
    if (!old) return;
    if (!moved && dist(p, origin) < 7) {
      touches.set(e.pointerId, p);
      invalidate();
      return;
    }
    invalidate();
    state.choice = undefined;
    const previous = moved ? old : origin;
    moved = true;
    touches.set(e.pointerId, p);
    if (touches.size === 2) {
      const other = [...touches.entries()].find(([id]) => id !== e.pointerId)![1];
      const middle = (a: Point) => pt((a.x + other.x) / 2, (a.y + other.y) / 2);
      zoomTo((camera.zoom * dist(p, other)) / Math.max(1, dist(old, other)), middle(old), middle(p));
    } else if (throwing) throwAt = floor(p);
    else if (!drag) camera.pan(p.x - previous.x, p.y - previous.y);
  }, { signal });
  canvas.addEventListener('pointerup', (e) => {
    const { game: g, paused } = state;
    if (!touches.delete(e.pointerId)) return;
    invalidate();
    const p = at(e);
    if (!moved && dist(p,origin)<7) {
      if (command) ren(command,origin);
      else tap(p, origin, pressedGuard);
    }
    else if (throwing && !paused && g.equipment.canThrow && dist(p, origin) > 15 && dist(p, screen(g.player.pos, 1)) > 17) {
      g.equipment.throwBolt(floor(p));
      sync();
    } else if (drag && Math.abs(p.x - origin.x) > 16) {
      fixtures.cart.activate(g, paused, p.x > origin.x ? 1 : -1);
      sync();
    }
    throwing = false;
    throwAt = undefined;
  }, { signal });
  canvas.addEventListener('pointercancel', (e) => {
    invalidate();
    touches.delete(e.pointerId);
    drag = false;
    throwing = false;
    throwAt = undefined;
    moved = true;
  }, { signal });
  function zoomTo(z: number, from?: Point, to?: Point) {
    invalidate();
    state.choice = undefined;
    const before = camera.zoom > 1.02;
    camera.scale(z, from, to);
    const enlarged = camera.zoom > 1.02;
    if (before !== enlarged || toolbar.read().enlarged !== enlarged) toolbar.publish({ ...toolbar.read(), enlarged });
  }
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomTo(camera.zoom * Math.exp(-e.deltaY * 0.002), pt(e.clientX, e.clientY));
  }, { signal });
  const zoom = () => zoomTo(camera.zoom > 1.02 ? 1 : 1.55);
  function cancel() {
    state.choice = undefined;
    touches.clear();
    moved = true;
    drag = throwing = false;
    pressedGuard = false;
    throwAt = undefined;
  }
  return {
    zoom, zoomTo, cancel,
    get throwAt() { return throwAt; },
    get press() {
      if (command || touches.size !== 1 || moved || state.aim) return;
      return { p: touches.values().next().value!, origin, pressedGuard };
    },
    get pressed() { return !command && touches.size === 1 && !moved && !state.aim ? hit(state.game, origin) ?? undefined : undefined; },
  };
}
