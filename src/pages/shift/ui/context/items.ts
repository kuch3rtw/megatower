import { contextItem, names, type Item } from '../../../../entities/shift';
import type { ContextRule } from './panel';

export const describe: Record<Item, string> = {
  barrel: 'На полу следы от обода. Будет слышен скрежет',
  service: 'Вниз ведёт лестница',
  rail: 'С кейсом придётся шумно перебросить его',
  tunnel: 'Внутри можно затаиться и развернуться',
  door: 'Нужен пропуск №09. Без карты — через перила',
  case: 'Коснись кейса и выбери «Забрать»',
  cart: 'Коснись груза, чтобы выбрать действие. Свайп вправо сразу задаёт толчок',
  light: 'Гасит свет на складе и в приёмке. Охрана видит хуже',
  computer: 'Диагностика отключит лазеры на 8 с',
  locker: 'Спрячься, пока охранник не видит. Тап по сцене — выйти',
  lift: 'Звонок отвлечёт охранника',
  radio: 'Через 4 с отвлечёт охранника',
};

export const itemsContext: ContextRule = ({ g, guide, hint }, panel) => {
  const id = contextItem(g, hint);
  if (id) {
    if (id === 'computer' && g.security.diagnosticLeft) return true;
    if (id === 'computer' && g.security.readingDispatch && !g.security.canDiagnose) {
      panel.text('Накладная К-17', g.security.dispatchReport, 'action', 'feedback');
      return true;
    }
    if (id === 'door') {
      panel.text(names.door, g.vault.open ? 'Коснись табло, чтобы закрыть' : g.vault.canScanCard ? 'Коснись табло, чтобы открыть' : '', 'action', 'advice');
      if (g.player.focus) panel.button('', 'cancel', 'cancel');
      return true;
    }
    panel.text(
      names[id],
      id === 'computer' && !g.security.canDiagnose
        ? 'Состояние груза К-17'
        : id === 'case' && g.cargo.behindDoor
        ? g.vault.doorLocked
          ? 'Дверь 09 заблокирована. Путь через перила'
          : g.vault.hasCard ? 'Коснись табло №09' : describe.door
        : id === 'lift' && g.cargo.carried
        ? 'Кейс у тебя'
        : id === 'light' && !g.props.power
        ? g.security.sensorsArmed
          ? 'Датчики К-17 на резервном питании'
          : ''
        : id === 'rail' && g.cargo.acrossRail
        ? 'К-17 лежит за перилами'
        : id === 'rail' && g.cargo.carried
        ? 'Громкий удар, затем прыжок'
        : id === 'tunnel' && g.cargo.carried
        ? '4,3 с · слышно скрежет'
        : describe[id],
      'action',
      id === 'light' && !g.props.power || id === 'lift' && g.cargo.carried || id === 'rail' && (g.cargo.acrossRail || g.cargo.carried) ||
        id === 'tunnel' && g.cargo.carried ? 'feedback' : 'advice',
    );
    if (id === 'case' && g.cargo.behindDoor) {
      if (g.loadout.includes('magnet') && g.equipment.magnetic(id) && g.equipment.ready.magnet <= g.time)
        panel.button('Притянуть', 'pull', 'primary');
    } else if (!g.targets.near(id))
      panel.button(g.actions.label(id), { kind: 'activate', id }, 'primary');
    else if (id === 'cart') {
      if (g.props.canRoll(1))
        panel.button('Толкнуть ↘', 'push', 'primary');
    } else panel.button(g.actions.label(id), { kind: 'use', id }, 'primary');
    if (g.player.focus) panel.button('', 'cancel', 'cancel');
  } else if (guide && g.cargo.parcel.kind === 'home') {
    if (g.player.trail.length === 1) panel.text('', '');
    else panel.text(
      g.player.quiet ? 'Низкая стойка' : 'Обычный шаг',
      g.events.used.size
        ? 'Оранжевый сектор показывает, куда смотрит охранник.'
        : 'Следы — только подойти. Рука — воспользоваться предметом.',
    );
    panel.button('Заново', 'setup');
  } else {
    panel.text(
      g.player.quiet ? 'Низкая стойка' : 'Обычный шаг',
      !g.equipment.boltsLeft ? 'Коснись пола или выбери предмет' : 'Свайп от Рэна — бросить гайку · ' + g.equipment.boltsLeft,
    );
    panel.button('Заново', 'setup');
  }
  return true;
};
