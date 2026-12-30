import { bindCameraInput, type CameraInput } from '../ren/camera-input';
import { bindHoldCancel, createWalkHold, tapSlop } from '../ren/walk-hold';

type Point = { x: number; y: number };
type Commit = () => void;
type Walk = { commit: Commit; select: (point: Point) => Commit | undefined };
type Press = Point & { id: number; action: Commit | Walk; dragged: boolean };

// Only a short tap commits the original action. On a walkable surface
// the pointer may already be travelling when the hold threshold expires.
export function bindPointerTap(
  surface: HTMLElement,
  begin: (point: Point) => Commit | Walk | undefined,
  clear: () => void,
  signal: AbortSignal,
  camera?: CameraInput,
) {
  let press: Press | undefined;
  const hold = createWalkHold(point => {
    if (press && typeof press.action !== 'function') press.action.select(point);
  });
  function cancel() {
    hold.clear();
    if (!press) return;
    press = undefined;
    clear();
  }
  function moved(e: PointerEvent, origin: Point) {
    return Math.hypot(e.offsetX - origin.x, e.offsetY - origin.y) >= tapSlop;
  }
  function discard(e: PointerEvent) {
    if (press?.id === e.pointerId) cancel();
  }
  const clearCamera = camera && bindCameraInput(surface, camera, {
    point: e => ({ x: e.offsetX, y: e.offsetY }),
    cancel, held: () => !!hold.point, ownsDrag: () => false, steer: hold.steer,
  }, signal);
  surface.addEventListener('pointerdown', e => {
    if (press && press.id !== e.pointerId && typeof press.action !== 'function') cancel();
    if (!e.isPrimary || e.button !== 0 || press) return;
    const point = { x: e.offsetX, y: e.offsetY };
    const action = begin(point);
    if (!action) return;
    surface.setPointerCapture(e.pointerId);
    press = { ...point, id: e.pointerId, action, dragged: false };
    if (typeof action !== 'function') hold.start(point, () => !!press, e);
  }, { signal });
  surface.addEventListener('pointermove', e => {
    if (press?.id !== e.pointerId) return;
    if (hold.track({ x: e.offsetX, y: e.offsetY }) || !moved(e, press)) return;
    if (typeof press.action === 'function') cancel();
    else press.dragged = true;
  }, { signal });
  surface.addEventListener('pointercancel', discard, { signal });
  surface.addEventListener('lostpointercapture', discard, { signal });
  surface.addEventListener('pointerup', e => {
    if (press?.id !== e.pointerId) return;
    const { action } = press;
    const commit = hold.point && typeof action !== 'function'
      ? action.select({ x: e.offsetX, y: e.offsetY })
      : press.dragged || moved(e, press) ? undefined : typeof action === 'function' ? action : action.commit;
    cancel();
    commit?.();
  }, { signal });
  bindHoldCancel(surface, cancel, signal);
  return () => { clearCamera?.(); cancel(); };
}
