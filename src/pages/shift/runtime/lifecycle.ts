import type { FrameLoop } from '../../../shared/lib/frame-loop';
import { toast } from '../ui/Mission';
import { toolbar } from '../ui/Toolbar';
import { element } from './dom';
import type { ShiftSession, View, Reset, Sync } from './session';

type Lifecycle = {
  dock?():Promise<void>;
  fail?(err:unknown):void;
  reset: Reset;
  sync: Sync;
  cancel(): void;
  motor(on: boolean): void;
  sample?(now: number, continuous: boolean): void;
};

export function bindLifecycle(canvas: HTMLCanvasElement, state: Pick<ShiftSession, 'game' | 'paused' | 'ready'>,
  { preload, resize }: Pick<View, 'preload' | 'resize'>, loop: Pick<FrameLoop, 'start' | 'stop' | 'invalidate'>,
  { reset, sync, cancel, motor, sample, dock, fail }: Lifecycle, signal: AbortSignal) {
  let docking=!!dock;
  let observer: ResizeObserver | undefined;
  function stop() {
    loop.stop();
    cancel();
    sample?.(0, false);
    motor(false);
  }

  signal.addEventListener('abort', () => {
    observer?.disconnect();
    stop();
  }, { once: true });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      if (state.ready && !docking) loop.start();
      return;
    }
    stop();
    if (!docking && state.game.started && !state.game.outcome) {
      state.paused = true;
      sync();
    }
  }, { signal });
  window.addEventListener('pageshow', event => {
    if (event.persisted && (!state.game.started || state.game.outcome)) reset(false);
  }, { signal });

  element('start').disabled = true;
  return preload(signal).then(async () => {
    if (signal.aborted) return;
    state.ready = true;
    const params = new URLSearchParams(location.search);
    if (dock) {
      reset(true);
      await dock();
      if(signal.aborted) return;
      docking=false;
    } else if (params.get('vent') === '1') reset(true, 'vent');
    else if (params.get('descent') === '1') reset(true, 'descent');
    else if (params.get('from') === 'komachi') reset(true);
    element('start').disabled = false;
    toolbar.publish({ ...toolbar.read(), ready: true });
    observer = new ResizeObserver(() => {
      resize();
      loop.invalidate();
    });
    for (const target of [canvas, element('stage'), document.querySelector('header')!, document.querySelector('footer')!])
      observer.observe(target);
    if (!document.hidden) loop.start();
  }).catch(err => {
    if (signal.aborted) return;
    if (fail) return fail(err);
    console.error(err);
    const error = 'Не удалось загрузить сцену. Обнови страницу.';
    toast.publish({ full: error, current: error, hidden: false });
  });
}
