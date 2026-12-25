import type { CargoView, LiftView, PassagesView, PlayerView } from '../../../../entities/shift';
import { fixed, names, tunnelCover } from '../../../../entities/shift';
import type { ContextRule } from './panel';

type State = {
  readonly cargo: Pick<CargoView, 'carried'>;
  readonly lift: Pick<LiftView, 'ascending' | 'departing'>;
  readonly passages: Pick<PassagesView, 'beforeVault' | 'progress' | 'transit' | 'waitingInside'>;
  readonly player: Pick<PlayerView, 'hidden' | 'queued' | 'quiet' | 'route'>;
};

export const movementContext: ContextRule<State> = ({ g }, panel) => {
  if (g.lift.departing) {
    panel.text('Спуск на лифте', 'К-17 у Рэна', 'feedback', 'feedback');
    return true;
  }
  if (g.lift.ascending) {
    panel.text(
      'Подъём на склад',
      g.player.route.length || g.player.queued ? 'Рэн двинется после стыковки' : 'Можно заранее выбрать путь',
      'feedback', g.player.route.length || g.player.queued ? 'feedback' : 'advice',
    );
    if (g.player.route.length || g.player.queued) panel.button('Сбросить', 'resetIntent');
    return true;
  }
  if (g.player.hidden) {
    panel.text('Рэн в шкафу', 'Тап по полу — выйти. По предмету — выбрать действие');
    return true;
  }
  if (g.passages.beforeVault) {
    panel.text('Бросок К-17', 'Рэн прыгнет за кейсом', 'action', 'action');
    panel.button('Остаться', 'resetIntent', 'primary');
    return true;
  }
  if (g.passages.waitingInside) {
    panel.text('Под стеллажом', 'Выбери точку на полу или сторону выхода', 'action', 'action');
    const liftAhead = g.passages.transit!.to.y > fixed.tunnel.y;
    panel.button(liftAhead ? 'К щитку' : 'К лифту', 'back');
    panel.button(liftAhead ? 'К лифту' : 'К щитку', 'forward', 'primary');
    return true;
  }
  if (g.passages.transit?.id === 'tunnel' && g.passages.progress < tunnelCover.end) {
    panel.text(
      'Лаз под стеллажом',
      g.passages.transit.hold ? 'Рэн остановится внутри' : g.cargo.carried ? 'Кейс скребёт по полу' : 'Рэн ползёт под грузом',
    );
    if (!g.passages.transit.hold) panel.button('Затаиться', 'hold', 'primary');
    return true;
  }
  if (g.passages.transit && !g.player.queued && g.player.route.length === 1) {
    panel.text(
      g.passages.transit.id === 'rail' ? names.rail : names.tunnel,
      g.passages.transit.id === 'rail' ? 'Рэн перелезает через перила' : 'Рэн ползёт под грузом',
    );
    return true;
  }
  if (g.player.route.length) {
    if (g.player.queued) {
      panel.text(
        g.player.queued.id === 'cart' ? 'Платформа ↘' : names[g.player.queued.id],
        g.player.queued.id === 'cart' ? '5 с под прикрытием шума' : g.player.queued.label,
        'action', g.player.queued.id === 'cart' ? 'advice' : 'action',
      );
      panel.button('Только подойти', 'walkOnly');
    } else panel.text('В пути', g.player.quiet ? 'Тихий шаг' : 'Коснись пола, чтобы сменить цель');
    panel.button('Стоп', g.passages.transit ? 'resetIntent' : 'stop', g.player.queued ? 'default' : 'primary');
    return true;
  }
  return false;
};
