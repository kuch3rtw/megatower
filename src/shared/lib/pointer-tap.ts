type Point = { x: number; y: number };
type Press = Point & { id: number; commit: () => void };

// Resolve the target on press. A drag, lost capture or scene change cancels
// the pending action even if the pointer later returns to its starting point.
export function bindPointerTap(
  surface: HTMLElement,
  begin: (point: Point) => (() => void) | undefined,
  clear: () => void,
  signal: AbortSignal,
) {
  let press: Press | undefined;
  function cancel() {
    if (!press) return;
    press = undefined;
    clear();
  }
  function moved(e: PointerEvent, origin: Point) {
    return Math.hypot(e.offsetX - origin.x, e.offsetY - origin.y) >= 7;
  }
  function discard(e: PointerEvent) {
    if (press?.id === e.pointerId) cancel();
  }
  surface.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || press) return;
    const point = { x: e.offsetX, y: e.offsetY };
    const commit = begin(point);
    if (!commit) return;
    surface.setPointerCapture(e.pointerId);
    press = { ...point, id: e.pointerId, commit };
  }, { signal });
  surface.addEventListener('pointermove', e => {
    if (press?.id === e.pointerId && moved(e, press)) cancel();
  }, { signal });
  surface.addEventListener('pointercancel', discard, { signal });
  surface.addEventListener('lostpointercapture', discard, { signal });
  surface.addEventListener('pointerup', e => {
    if (press?.id !== e.pointerId) return;
    const down = press;
    cancel();
    if (!moved(e, down)) down.commit();
  }, { signal });
  signal.addEventListener('abort', cancel, { once: true });
  return cancel;
}
