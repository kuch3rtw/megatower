import { fixtures, type InteractionId, type Item, type RelayAction } from '../../../entities/shift';
import { createRenControls } from '../../../shared/ren/controls';
import { guardPlan } from './guard';
import type { ActionChoice, ShiftSession } from './session';

export type ObjectAction =
  | { kind: 'steal'; id: 'patrol' | 'watch' }
  | { kind: 'vent'; id: RelayAction }
  | { kind: 'activate'; id: InteractionId }
  | { kind: 'use'; id: Item };

type Interaction = ObjectAction
  | { kind: 'guard'; choice: Extract<ActionChoice, { room: 'guard' }> }
  | { kind: 'receiving' } | { kind: 'hide' };

export function createShiftRen(state: Pick<ShiftSession, 'game' | 'paused' | 'aim'>) {
  return createRenControls<Interaction>({
    get moving() { return !!state.game.player.route.length; },
    get canResume() { return state.game.player.canResume; },
    get quiet() { return state.game.player.quiet; },
    allows(command) {
      const { game: g, paused, aim } = state;
      if (command === 'cancel') return true;
      if (command === 'stop') return !g.passages.transit;
      if (g.locked || g.ventilation.changingFloor || g.devices.cutting) return false;
      if (command === 'move' || command === 'interact') return !aim;
      if (command === 'toggle') return !g.player.hidden;
      return !paused && !aim && g.started && !g.lift.ascending && !g.passages.transit &&
        g.door10.progress >= 1 && !g.player.hidden;
    },
    move: (to, steps) => state.game.player.walk(to, state.paused, steps),
    stop: () => state.game.player.interrupt(),
    resume: () => state.game.player.resume(),
    cancel() {
      const { player, events } = state.game;
      const saved = player.canResume;
      player.stop();
      if (saved) events.note('Путь отменён', 'feedback');
    },
    toggle: () => state.game.player.toggleQuiet(),
    interact(action) {
      const { game: g, paused } = state;
      if (action.kind === 'steal') {
        if (paused || g.theft.pending) return;
        if (action.id === 'watch') g.watch?.steal(g);
        else g.theft.request();
        return;
      }
      if (action.kind === 'use') {
        if (paused) g.events.note('Сними паузу для действия', 'advice');
        else g.actions.use(action.id);
        return;
      }
      if (action.kind === 'activate') return fixtures[action.id].activate(g, paused);
      if (action.kind === 'vent') return g.ventilation.operate(action.id, paused);
      if (action.kind === 'hide') return g.actions.hideInTunnel(paused);
      if (action.kind === 'receiving') return g.transfer.approach(paused);
      const { choice } = action;
      const plan = choice.plan ?? guardPlan(g, choice.id, choice.cell, paused);
      if (plan.steal) g.theft.approachPass(choice.id, plan.steal, paused);
    },
  });
}

export type ShiftRen = ReturnType<typeof createShiftRen>;
