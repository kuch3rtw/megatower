import { seconds, type Hint } from '../../../entities/shift';
import { controlState, panel, type Command } from '../../../features/shift-controls';
import { fmt } from '../api/history';
import { updateMission } from '../ui/Mission';
import { clockView } from '../ui/Clock';
import { toolbar } from '../ui/Toolbar';
import { contextView } from '../ui/Context';
import { selectContext } from '../ui/context/select';
import type { ContextCommand } from '../ui/context/panel';
import type { ShiftSession, View } from './session';
import { element, visible } from './dom';

type Commands = { dispatch(id: Command): void; runContext(id: ContextCommand): void };

export function createHud(state: ShiftSession, { camera, screen }: Pick<View, 'camera' | 'screen'>,
  { dispatch, runContext }: Commands, invalidate: () => void) {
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
      !paused && !aim && !g.locked && (stealTen || g.theft.canPrepareTheft || g.theft.pending)
        ? camera.theftPrompt(screen(stealTen ? g.watch!.pos : g.patrolGuard.pos), screen(g.player.pos), g.patrolGuard.suspicion > 0 || g.patrol.mode !== 'patrol')
        : undefined;
    visible('steal', !!steal);
    if (steal) {
      stealButton.style.translate = `${steal.left}px ${steal.top}px`;
      stealButton.classList.toggle('side', steal.side);
      stealButton.classList.toggle('cancel', g.theft.pending);
      const label = g.theft.pending ? 'Отменить кражу' : stealTen ? 'Украсть карту 10' : 'Украсть карту';
      if (stealButton.getAttribute('aria-label') !== label) stealButton.setAttribute('aria-label', label);
    }
    visible('drop', g.cargo.canDrop && !paused && !aim);
    const urgent = updateMission(g, hintMode, {
      paused, descent: practice === 'descent', ready, previous: !!previous, stealing: !!steal,
    });
    if (!g.started) return;
    if (paused !== toolbar.read().paused) toolbar.publish({ ...toolbar.read(), paused });
    panel.publish({ ...controlState(g, aim, paused), dispatch });
    const next = selectContext({ g, paused, aim, guide, hintMode, hint }, contextView.read().panel);
    contextView.publish({ panel: next, urgent, dispatch: runContext });
  }
  return sync;
}
