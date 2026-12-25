import type {
  PlayerView, ReceivingDoorView, SecurityView, TheftView, VentilationView,
} from '../../../../entities/shift';
import { names } from '../../../../entities/shift';
import type { ContextRule } from './panel';

type State = {
  readonly door10: Pick<ReceivingDoorView, 'crossingRequested'>;
  readonly player: Pick<PlayerView, 'focus' | 'hidden' | 'leavingLocker' | 'queued' | 'route'>;
  readonly security: Pick<SecurityView, 'alarm' | 'passAlarm' | 'title'>;
  readonly theft: Pick<TheftView, 'pending'>;
  readonly ventilation: Pick<VentilationView, 'changingFloor' | 'order'>;
};

export const sessionContext: ContextRule<State> = ({ g, paused }, panel) => {
  if (paused) {
    panel.text(
      'Пауза',
      g.ventilation.order
        ? g.ventilation.order === 'wires'
          ? 'К кабелю К-17'
          : g.ventilation.order === 'duct' ? 'К решётке' : g.ventilation.order === 'exit' ? 'К лестнице' : 'К оборудованию'
        : g.player.queued
        ? names[g.player.queued.id] + ' · ' + g.player.queued.label
        : g.player.focus
        ? names[g.player.focus]
        : g.player.leavingLocker
        ? 'Выйти из шкафа'
        : g.ventilation.changingFloor ? 'Рэн на лестнице'
        : g.player.hidden
        ? 'Тап по сцене запланирует выход'
        : 'Касания пола добавляют точки пути',
      'system', g.ventilation.order || g.player.queued || g.player.focus || g.player.leavingLocker ? 'action' : 'advice',
    );
    if (!g.ventilation.changingFloor && (g.door10.crossingRequested || g.player.route.length || g.player.queued || g.player.leavingLocker || g.theft.pending))
      panel.button('Сбросить', 'resetIntent');
    panel.button('Заново', 'setup');
    return true;
  }
  if (g.security.alarm) {
    panel.text(g.security.title, g.security.passAlarm ? 'Патрульный поднял тревогу' : 'Датчики выдали твою позицию', 'feedback', 'feedback');
    panel.button('Заново', 'restart');
    return true;
  }
  return false;
};
