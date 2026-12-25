import { createRenMenu } from '../../shared/ren/menu';
import { fixed, controls, Game } from '../../entities/shift';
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

export type ReturnTrip = {
  pivot:{x:number;y:number;scale:number};
  offset:{x:number;y:number};
  facing:number;
  quiet:boolean;
  won:boolean;
};
export type Arrival = {
  leave(trip:ReturnTrip):Promise<void>;
  dock?(frame:()=>{x:number;y:number;scale:number}):Promise<void>;
  fail?(error:unknown):void;
};

export function mountShift(canvas: HTMLCanvasElement, arrival?:Arrival) {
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
  const tap = createTap(state, view, element('detail'), sync);
  const menu = createRenMenu(signal);
  const gestures = bindGestures(canvas, state, view, {
    invalidate, sync, tap,
    ren(command) {
      const g = state.game;
      if (state.paused || g.locked || g.passages.transit || g.door10.progress < 1 || g.player.hidden) return;
      state.choice = undefined;
      if (command === 'stop') g.player.interrupt();
      else if (!g.player.route.length) menu.open(view.renAnchor(g.player.quiet),{
        frame:view.camera.arcFrame,
        quiet:g.player.quiet,
        toggle:() => { g.player.toggleQuiet(); sync(); },
        resume:g.player.canResume ? () => { g.player.resume(); sync(); } : undefined,
      });
      sync();
    },
  }, signal);
  const finish=()=>dialogs.finish(!!arrival);
  const frame = createFrame(state, view, gestures, menu, dialog, sync, finish, audio, sample);
  const deck=()=>({...view.screen(fixed.lift,state.game.lift.platformHeight),scale:view.camera.s});
  let leaving=false;
  const loop = new FrameLoop((now,dt)=>{
    if (leaving) return false;
    const continuous=frame(now,dt);
    const g=state.game;
    if (!arrival || state.practice || !(g.lift.returned || g.outcome==='won')) return continuous;
    leaving=true;
    loop.stop();
    state.ready=false;
    gestures.cancel();
    audio.motor(false);
    const p=g.player.pos;
    const trip={
      pivot:deck(), offset:{x:p.x-fixed.lift.x,y:p.y-fixed.lift.y},
      facing:g.player.facing,quiet:g.player.quiet,won:g.outcome==='won',
    };
    void arrival.leave(trip).catch(error=>{
      console.error(error);
      if (signal.aborted) return;
      const retry=element('return-deck');
      retry.hidden=false;
      retry.textContent='Повторить спуск';
      retry.onclick=()=>{ retry.hidden=true; leaving=false; loop.start(); };
    });
    return false;
  });

  function reset(start: boolean, room?: Practice) {
    menu.close();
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
  const dock=arrival?.dock && (()=>arrival.dock!(()=>{
    view.resize();
    frame(performance.now(),0);
    return deck();
  }));
  void bindLifecycle(canvas, state, view, loop, {
    reset, sync, cancel: gestures.cancel, motor: audio.motor, sample, dock, fail:arrival?.fail,
  }, signal);
  return () => {
    events.abort();
    dialogs.close();
    toolbar.publish(initialToolbar);
    panel.publish({});
    contextView.publish({});
  };
}
