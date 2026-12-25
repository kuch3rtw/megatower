import { createShiftRen } from './ren';
import { bindActionArc } from './action-arc';
import { relay } from '../../../entities/shift';
import type { Command } from '../../../features/shift-controls';
import { dispatchContext } from '../ui/context/dispatch';
import type { ContextCommand } from '../ui/context/panel';
import type { ShiftSession, Reset, Sync } from './session';
import { element } from './dom';

type Actions = { reset: Reset; sync: Sync; finish(): void; openMap(): void };

export function bindCommands(state: Pick<ShiftSession, 'game' | 'paused' | 'aim' | 'practice' | 'choice'>,
  { reset, sync, finish, openMap }: Actions, signal: AbortSignal) {
  const ren = createShiftRen(state);
  bindActionArc(state, ren, sync, finish, signal);
  element('start').addEventListener('click', () => reset(true), { signal });
  const stealButton = element('steal');
  stealButton.addEventListener('pointerdown', e => stealButton.setPointerCapture(e.pointerId), { signal });
  stealButton.addEventListener('click', () => {
    const { game: g, paused, aim } = state;
    if (!paused && !aim) {
      if (g.watch?.canSteal(g) && !g.theft.pending) g.watch.steal(g);
      else g.theft.request();
    }
    sync();
  }, { signal });
  element('return-deck').addEventListener('click', () => {
    if (state.paused || state.aim || state.practice || !state.game.lift.canReturn) return;
    state.choice=undefined;
    state.game.lift.returnEmpty();
    sync();
  }, { signal });
  element('drop').addEventListener('click', () => {
    const { game: g, paused, aim } = state;
    if (!paused && !aim) g.cargo.drop();
    sync();
  }, { signal });
  const pause = () => {
    state.paused = !state.paused;
    state.aim = '';
    sync();
  };
  function dispatch(id: Command) {
    const g = state.game;
    if (id === 'exit' || id === 'wires' || id === 'duct') ren.move(relay[id]);
    else if (id === 'quiet') ren.toggle();
    else if (id === 'optic') g.equipment.activate(id);
    else if (state.aim === id) state.aim = '';
    else if (g.equipment.activate(id)) {
      g.player.select();
      state.aim = id;
    } else g.events.note('Для активации остановись на открытом месте', 'advice');
    sync();
  }
  function clearAim() {
    state.game.player.select();
    state.aim = '';
  }
  function runContext(command: ContextCommand) {
    dispatchContext(command, { ren, g: state.game, practice: state.practice, reset, clearAim, openMap });
    if (typeof command === 'object' && state.game.outcome) finish();
    sync();
  }
  return { ren, pause, dispatch, runContext };
}
