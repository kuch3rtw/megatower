import type { PlayerView, ReaderView, TheftView } from '../../../../entities/shift';
import { gear } from '../../../../entities/shift';
import type { ContextRule } from './panel';

type State = {
  readonly player: Pick<PlayerView, 'focus' | 'quiet' | 'route'>;
  readonly reader: Pick<ReaderView, 'cardCheck'>;
  readonly theft: Pick<TheftView, 'behindGuard' | 'canPrepareTheft' | 'pending' | 'theftStep'>;
};

export const stealthContext: ContextRule<State> = ({ g, aim }, panel) => {
  if (aim) {
    panel.text(gear[aim], aim === 'blink' ? 'Коснись подсвеченного места' : 'Выбери кейс, платформу или табло открытой двери №09', 'action');
    panel.button('', 'cancel', 'cancel');
    return true;
  }
  if ((g.theft.behindGuard || g.theft.canPrepareTheft) && !g.player.focus) {
    if (g.theft.canPrepareTheft && !g.theft.pending)
      panel.button('Украсть', { kind: 'steal', id: 'patrol' }, 'primary');
    panel.text(
      'Пропуск №09 · Хранилище',
      g.theft.pending
        ? g.player.route.length
          ? 'Рэн подкрадывается со спины'
          : 'Рэн ждёт, пока карта вернётся на пояс'
        : g.reader.cardCheck && g.player.quiet
        ? g.theft.theftStep
          ? 'Рэн сделает шаг и дождётся карты'
          : 'Можно заранее дать команду на кражу'
        : g.theft.theftStep
        ? 'Остался один тихий шаг'
        : g.player.quiet
        ? 'Сними с пояса, пока он не обернулся'
        : 'Подкрадись в режиме «Тихо»',
      'action',
    );
    return true;
  }
  return false;
};
