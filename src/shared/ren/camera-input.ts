import { roomGesture, wheelFactor } from './room-gesture';
import { bindHoldCancel } from './walk-hold';

type Point = { x: number; y: number };
export type CameraInput = {
  enabled(): boolean;
  zoom(): number;
  pan(dx: number, dy: number): void;
  scale(z: number, from: Point, to?: Point): void;
};
type Press = {
  point(event: PointerEvent | WheelEvent): Point;
  cancel(): void;
  held(): boolean;
  ownsDrag(): boolean;
  steer(p: Point): void;
};

// Register before the room's tap handlers. Once a camera gesture wins,
// neither finger can issue a walk, even if the second one lifts first.
export function bindCameraInput(surface: HTMLElement, camera: CameraInput, press: Press, signal: AbortSignal) {
  const gesture=roomGesture({
    cancel:press.cancel,
    steer:press.steer,
    pan(from,to,ratio,pinch) {
      if(pinch) camera.scale(camera.zoom()*ratio,from,to);
      else camera.pan(to.x-from.x,to.y-from.y);
    },
  });
  const consume = (e:Event) => { e.preventDefault(); e.stopImmediatePropagation(); };
  surface.addEventListener('pointerdown', e => {
    if (!camera.enabled() || (e.button !== 0 && e.button !== 2)) return;
    surface.setPointerCapture(e.pointerId);
    if(gesture.down(e,press.point(e))) consume(e);
  }, {signal});
  function track(e:PointerEvent) {
    if(!gesture.has(e.pointerId)) return;
    if(!camera.enabled()) {
      gesture.clear();
      press.cancel();
      return;
    }
    if(gesture.drag?.kind!=='pan' && press.ownsDrag()) return;
    gesture.move(e,press.point(e),press.held());
    if(gesture.drag?.kind==='pan') consume(e);
  }
  surface.addEventListener('pointermove',track,{signal});
  function finish(e:PointerEvent) {
    // A fast swipe may have no intermediate move event.
    if(e.type==='pointerup' && gesture.drag?.kind==='pending') track(e);
    if(gesture.release(e.pointerId)?.kind==='pan') consume(e);
  }
  for (const name of ['pointerup','pointercancel','lostpointercapture'] as const)
    surface.addEventListener(name,finish,{signal});
  surface.addEventListener('wheel', e => {
    if (!camera.enabled()) return;
    e.preventDefault();
    if (gesture.drag || press.held()) return;
    camera.scale(camera.zoom()*wheelFactor(e),press.point(e));
  }, {passive:false, signal});
  bindHoldCancel(surface,gesture.clear,signal);
  return gesture.clear;
}
