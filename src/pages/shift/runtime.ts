import { controls, Game } from '../../entities/shift';
import { panel } from '../../features/shift-controls';
import { FrameLoop } from '../../shared/lib/frame-loop';
import { loadHistory } from './api/history';
import { readKit } from './kit';
import { bindCommands } from './runtime/commands';
import { createDialogs } from './runtime/dialogs';
import { element, visible } from './runtime/dom';
import { createFrame } from './runtime/frame';
import { bindGestures } from './runtime/gestures';
import { createHud } from './runtime/hud';
import { bindLifecycle } from './runtime/lifecycle';
import { createPreferences } from './runtime/preferences';
import { ShiftSession } from './runtime/session';
import { createTap } from './runtime/tap';
import { contextView } from './ui/Context';
import type { Practice } from './ui/Dialogs';
import { createFrameSampler } from './ui/FrameStats';
import { initialToolbar, toolbar } from './ui/Toolbar';
import { createSound } from './sound';
import { createView } from './view';

export function mountShift(canvas: HTMLCanvasElement) {
  const events = new AbortController();
  const { signal } = events;
  const dialog = document.querySelector('dialog')!;
  const view = createView(canvas);
  const audio = createSound(signal);
  const state = new ShiftSession(loadHistory(), new Game(readKit().loadout));
  const sample = import.meta.env.DEV && new URLSearchParams(location.search).has('fps') ? createFrameSampler() : undefined;
  const invalidate = () => loop.invalidate();
  const dialogs = createDialogs(state, dialog, reset, invalidate);
  const commands = bindCommands(state, { ...dialogs, reset, sync: () => sync() }, signal);
  const sync = createHud(state, view, commands, invalidate);
  const tap = createTap(state, view, element('detail'), sync, dialogs.finish);
  const gestures = bindGestures(canvas, state, view, { invalidate, sync, tap }, signal);
  const frame = createFrame(state, view, gestures, dialog, sync, dialogs.finish, audio, sample);
  const loop = new FrameLoop(frame);

  function reset(start: boolean, room?: Practice) {
    const wasPlaying = state.game.started;
    dialogs.close();
    gestures.cancel();
    state.begin(new Game(readKit().loadout), start, room);
    if (!start || wasPlaying || room === 'descent') gestures.zoomTo(1);
    present(start);
  }

  function present(start: boolean) {
    const { loadout } = state.game;
    element('setup').classList.toggle('equipped', controls.some(id => loadout.includes(id)));
    toolbar.publish({ ...toolbar.read(), playing: start, paused: false });
    visible('setup', !start);
    visible('playing', start);
    if (!start) {
      element('detail').className = 'advice';
      element('detail').textContent = 'Коснись предмета на складе, чтобы узнать, как он работает.';
    }
    sync();
    if (state.ready) view.resize();
  }

  const preferences = createPreferences(state, invalidate, audio.toggle, signal);
  toolbar.publish({ ...initialToolbar, actions: {
    ...preferences, map: dialogs.openMap, history: dialogs.history, help: dialogs.help,
    pause: commands.pause, zoom: gestures.zoom,
  } });
  present(false);
  void bindLifecycle(canvas, state, view, loop, { reset, sync, cancel: gestures.cancel, motor: audio.motor, sample }, signal);
  return () => {
    events.abort();
    dialogs.close();
    toolbar.publish(initialToolbar);
    panel.publish({});
    contextView.publish({});
  };
}
