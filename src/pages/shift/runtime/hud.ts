import { seconds, type Hint } from '../../../entities/shift';
import { controlState, panel, type Command } from '../../../features/shift-controls';
import { fmt } from '../api/history';
import { updateMission } from '../ui/Mission';
import { clockView } from '../ui/Clock';
import { toolbar } from '../ui/Toolbar';
import { contextView } from '../ui/Context';
import { selectContext } from '../ui/context/select';
import { ContextPanel, type ContextCommand } from '../ui/context/panel';
import type { ShiftSession, View } from './session';
import { element, visible } from './dom';

type Commands = { dispatch(id: Command): void; runContext(id: ContextCommand): void };

export function createHud(state: ShiftSession, { camera, screen }: Pick<View, 'camera' | 'screen'>,
  { dispatch, runContext }: Commands, invalidate: () => void) {
  const empty = new ContextPanel();
  const stealButton = element('steal');
  function sync(hint?: Hint, rendering = false) {
    const { game: g, paused, aim, practice, ready, previous, hintMode, history: { guide } } = state;
    if (!rendering) invalidate();
    clockView.publish({
      timer: fmt(seconds(g.time)), hasCard: g.vault.hasCard, hasTen: g.door10.hasTen,
      armor: g.equipment.armor, chance: g.equipment.chanceReady,
    });
    const stealTen = g.watch?.canSteal(g) && !g.theft.pending;
    const steal =
      !state.choice && !paused && !aim && !g.locked && (stealTen || g.theft.canPrepareTheft || g.theft.pending)
        ? camera.theftPrompt(screen(stealTen || g.theft.approaching === 'watch' ? g.watch!.pos : g.patrolGuard.pos), screen(g.player.pos), g.patrolGuard.suspicion > 0 || g.patrol.mode !== 'patrol')
        : undefined;
    visible('steal', !!steal);
    if (steal) {
      stealButton.style.translate = `${steal.left}px ${steal.top}px`;
      stealButton.classList.toggle('side', steal.side);
      stealButton.classList.toggle('cancel', g.theft.pending);
      const label = g.theft.pending ? 'Отменить кражу' : stealTen ? 'Украсть карту 10' : 'Украсть карту';
      if (stealButton.getAttribute('aria-label') !== label) stealButton.setAttribute('aria-label', label);
    }
    visible('return-deck', !practice && !paused && !aim && (!state.choice || state.choice.id==='lift') && g.lift.canReturn);
    visible('drop', !state.choice && g.cargo.canDrop && !paused && !aim);
    const urgent = updateMission(g, hintMode, {
      access: state.choice?.id === 'door' || state.choice?.id === '10' ? undefined : state.access,
      paused, descent: practice === 'descent', ready, previous: !!previous, stealing: !!steal,
    });
    if (!g.started) return;
    if (paused !== toolbar.read().paused) toolbar.publish({ ...toolbar.read(), paused });
    panel.publish({ ...controlState(g, aim, paused), dispatch });
    const choice = state.choice;
    if (choice) {
      // The selected object owns the arc. Don't advertise a nearby action underneath it.
      contextView.publish({ panel: empty, urgent, dispatch: runContext });
      return;
    }
    if (g.theft.approaching && !urgent && !paused) {
      const info = new ContextPanel();
      const plan = g.theft.intercepting;
      const until = plan && (g.theft.awaitingDeparture ? plan.depart : plan.ready);
      const time = until && until > g.time ? ' · ' + Math.ceil(seconds(until - g.time)) + ' с' : '';
      const phase = g.theft.awaitingDeparture ? 'Ждём у старта' : g.player.route.length ? 'Тихий подход' :
        plan && plan.ready > g.time ? 'Ждём у поста' : 'Ждём карту';
      info.text((plan ? 'Перехват' : 'Кража') + (g.theft.approaching === 'watch' ? ' №10' : ' №09'),
        phase + time, 'action', 'action');
      info.button('Отмена', 'stop');
      contextView.publish({ panel: info, urgent, dispatch: runContext });
      return;
    }
    const next = selectContext({ g, paused, aim, guide, hintMode, hint, priority: state.goal ?? state.access }, contextView.read().panel);
    contextView.publish({ panel: next, urgent, dispatch: runContext });
  }
  return sync;
}
