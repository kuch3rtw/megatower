import { gear, machines, nearby, patrolStatus } from '../../../../entities/shift';
import type { ContextRule } from './panel';

export const receivingContext: ContextRule = ({ g, aim }, panel) => {
  if (g.watch?.canSteal(g) && !aim && !g.theft.pending) {
    panel.text('Пропуск №10 · Приёмка', 'Можно украсть с места', 'action');
    panel.button('Украсть', { kind: 'steal', id: 'watch' }, 'primary');
    if (g.player.route.length) panel.button('Стоп', 'stop');
    return true;
  }
  if (g.zone.receiving && aim) {
    panel.text(gear[aim], aim === 'blink' ? 'Выбери подсвеченную клетку' : 'Коснись кейса', 'action');
    panel.button('', 'cancel', 'cancel');
    return true;
  }
  if (g.bay.order) {
    panel.text(machines[g.bay.order].label, machines[g.bay.order].hint, 'action');
    panel.button('Стоп', 'resetIntent');
    return true;
  }
  if (g.door10.crossingRequested || (g.door10.inside && !g.passages.transit)) {
    const localPanel = g.door10.inside && !g.player.route.length ? nearby(g) : undefined;
    panel.text(
      g.bay.cabinet.collecting ? 'Открыть короб №09' : g.player.queued ? g.player.queued.label : g.door10.inside ? 'Приёмка · 10' : 'Дверь 10',
      !g.door10.inside ? ''
        : localPanel?.id === 'duct' ? 'Лаз за ящиками'
        : g.bay.steamLeft ? 'Пар скрывает обзор · ' + Math.ceil(g.bay.steamLeft) + ' с'
        : g.bay.beltProgress < 1 ? 'Идёт отгрузка'
        : g.bay.divertingPatrol ? patrolStatus(g) : '',
      g.bay.cabinet.collecting || g.player.queued ? 'action' : 'system',
      g.door10.inside ? 'feedback' : 'advice',
    );
    if (g.player.route.length) panel.button('Стоп', 'stop');
    else if (localPanel?.def.mount && !g.bay.cabinet.collecting && !g.player.queued)
      panel.button(localPanel.id === 'cabinet' ? 'Взять №09' : localPanel.def.label,
        { kind: 'activate', id: localPanel.id }, 'primary');
    else panel.button('Заново', 'retry');
    return true;
  }
  return false;
};
