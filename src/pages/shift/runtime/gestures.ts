import { bindHoldCancel, createWalkHold, approachWalk, tapSlop } from '../../../shared/ren/walk-hold';
import type { RenCommand } from '../../../shared/ren/tap';
import { dist, fixtures, pt, type Point } from '../../../entities/shift';
import { heldDestination, type Picking } from './tap';
import { toolbar } from '../ui/Toolbar';
import type { ShiftSession, View, Sync } from './session';

type Actions = {
  invalidate(): void;
  sync: Sync;
  move(cell: Point, steps?: Point[]): void;
  pressSelf(): RenCommand | undefined;
  ren(command: RenCommand, p: Point): void;
  tap(p: Point, origin: Point, pressedGuard: ReturnType<View['hitGuard']>): void;
};

export function bindGestures(canvas: HTMLCanvasElement, state: Pick<ShiftSession, 'game' | 'aim' | 'paused' | 'choice'>,
  view: Picking & Pick<View, 'hitRen'>,
  { invalidate, sync, tap, ren, pressSelf, move }: Actions, signal: AbortSignal) {
  const { camera, hit, hitRen, hitGuard, screen, floor } = view;
  const touches = new Map<number, Point>();
  let command: RenCommand | undefined;
  let origin = pt(0, 0),
    pressedGuard: ReturnType<View['hitGuard']> = false,
    moved = false,
    drag = false;
  let throwing = false,
    throwAt: Point | undefined;
  let trail: Point[] | undefined;
  let selection: ReturnType<typeof heldDestination> | undefined;
  function select(p: Point) {
    const { game: g, paused } = state;
    const next = heldDestination(g, view, p, paused);
    selection = next;
    if (!next.cell || !next.steps || g.passages.transit) return;
    const steps = approachWalk(trail, next.cell, next.steps,
      (via, avoid) => g.player.planWalk(via, paused, avoid),
      (a, b) => g.routes.walkRoute(a, b)?.length === 1, g.routes.prefix(paused).length);
    trail = steps;
    selection = { ...next, steps };
  }
  const hold = createWalkHold(p => {
    select(p);
    // A held pointer owns the floor, even if the original tap hit a sprite.
    state.choice = undefined;
    pressedGuard = drag = throwing = false;
    throwAt = undefined;
    invalidate();
  });
  function canSelect() {
    const { game: g } = state;
    return g.started && !g.locked && !g.outcome && !state.aim && !g.player.hidden &&
      !g.ventilation.changingFloor && !g.devices.cutting && g.door10.progress === 1 &&
      (!g.passages.transit || g.passages.waitingInside);
  }
  function at(e: PointerEvent) {
    return pt(e.clientX, e.clientY);
  }
  canvas.addEventListener('pointerdown', (e) => {
    const { game: g, paused, aim } = state;
    if (e.button !== 0 || g.door10.progress < 1 || g.ventilation.changingFloor) return;
    invalidate();
    const p = at(e);
    canvas.setPointerCapture(e.pointerId);
    hold.clear();
    trail = selection = undefined;
    touches.set(e.pointerId, p);
    origin = p;
    moved = touches.size > 1;
    if (moved) state.choice = undefined;
    // Retain the intended target even if the guard turns or puts the card
    // back between pointerdown and pointerup. Never fall through to the floor.
    const intent = moved ? undefined : pressSelf();
    command = intent && hitRen(p) ? intent : undefined;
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
    if (moved || command || !canSelect() || !camera.contains(p)) return;
    hold.start(p, canSelect);
  }, { signal });
  canvas.addEventListener('pointermove', (e) => {
    const old = touches.get(e.pointerId),
      p = at(e);
    if (!old) return;
    if (hold.track(p)) {
      touches.set(e.pointerId, p);
      return;
    }
    if (!moved && dist(p, origin) < tapSlop) {
      touches.set(e.pointerId, p);
      invalidate();
      return;
    }
    invalidate();
    state.choice = undefined;
    // At 1× the camera cannot pan. Track early drift until the hold
    // threshold, while still allowing a quick swipe to push the cart.
    if (camera.zoom !== 1 || throwing) hold.clear();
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
    const held = !!hold.point;
    hold.clear();
    if (held) {
      if (canSelect()) {
        select(p);
        if (selection?.cell) move(selection.cell, selection.steps);
      }
      sync();
      return;
    }
    if (!moved && dist(p,origin)<tapSlop) {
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
  function discard(e: PointerEvent) {
    if (!touches.delete(e.pointerId)) return;
    hold.clear();
    invalidate();
    drag = false;
    throwing = false;
    throwAt = undefined;
    moved = true;
  }
  canvas.addEventListener('pointercancel', discard, { signal });
  canvas.addEventListener('lostpointercapture', discard, { signal });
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
    if (hold.point) return;
    zoomTo(camera.zoom * Math.exp(-e.deltaY * 0.002), pt(e.clientX, e.clientY));
  }, { signal });
  const zoom = () => zoomTo(camera.zoom > 1.02 ? 1 : 1.55);
  function cancel() {
    hold.clear();
    state.choice = undefined;
    touches.clear();
    moved = true;
    drag = throwing = false;
    pressedGuard = false;
    throwAt = undefined;
  }
  function abandon() {
    if (!touches.size) return;
    cancel();
    invalidate();
  }
  bindHoldCancel(canvas, abandon, signal);
  return {
    zoom, zoomTo, cancel,
    get selection() {
      return hold.point && selection;
    },
    get throwAt() { return throwAt; },
    get press() {
      if (hold.point || command || touches.size !== 1 || moved || state.aim) return;
      return { p: touches.values().next().value!, origin, pressedGuard };
    },
    get pressed() { return !hold.point && !command && touches.size === 1 && !moved && !state.aim ? hit(state.game, origin) ?? undefined : undefined; },
  };
}
