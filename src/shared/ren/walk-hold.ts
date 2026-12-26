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
