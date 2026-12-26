type Point = { x: number; y: number };

export const tapSlop = 7;

export function walkHoldLabel(reachable: boolean) {
  return reachable ? 'Пауза · Отпусти, чтобы идти' : 'Пауза · Нет прохода';
}

// Each scene projects pointer coordinates onto its own floor. Only the
// gesture owns the temporary pause, independent of the player's pause menu.
export function createWalkHold(preview: (p: Point) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let point: Point | undefined;
  function clear() {
    clearTimeout(timer);
    timer = undefined;
    point = undefined;
  }
  function start(p: Point, allowed: () => boolean) {
    clear();
    point = p;
    timer = setTimeout(() => {
      timer = undefined;
      if (point && allowed()) preview(point);
      else clear();
    }, 300);
  }
  function track(p: Point) {
    if (!point) return false;
    point = p;
    if (timer !== undefined) return false;
    preview(p);
    return true;
  }
  return { start, track, clear, get point() { return timer === undefined ? point : undefined; } };
}

export function bindHoldCancel(surface: HTMLElement, cancel: () => void, signal: AbortSignal) {
  const win = surface.ownerDocument?.defaultView;
  win?.addEventListener('blur', cancel, { signal });
  win?.addEventListener('keydown', e => { if (e.key === 'Escape') cancel(); }, { signal });
  surface.addEventListener('contextmenu', e => e.preventDefault(), { signal });
  signal.addEventListener('abort', cancel, { once: true });
}

// Only the side of entry matters. Replan from Ren with the destination
// blocked until the last step, so an approach never crosses its own goal.
export function approachWalk(previous: Point[] | undefined, target: Point, direct: Point[],
  plan: (via: Point, avoid: Point) => Point[] | undefined,
  canEnter: (via: Point, target: Point) => boolean, locked = 0) {
  const last = previous?.at(-1);
  if (!previous || !last || direct.length <= locked) return direct;
  const dx = last.x - target.x, dy = last.y - target.y;
  // Pointerup and sub-cell motion must keep the previewed side.
  if (!dx && !dy) return previous;
  if (Math.abs(dx) === Math.abs(dy)) return direct;
  const via = Math.abs(dx) > Math.abs(dy)
    ? { x: target.x + Math.sign(dx), y: target.y }
    : { x: target.x, y: target.y + Math.sign(dy) };
  const entry = direct.at(-2);
  if (entry?.x === via.x && entry.y === via.y) return direct;
  if (!canEnter(via, target)) return direct;
  const steps = plan(via, target);
  return steps ? [...steps, target] : direct;
}
