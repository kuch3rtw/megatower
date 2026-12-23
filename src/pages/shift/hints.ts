import type { Hint } from './guide';
import type { Game } from './game';

export type HintMode = 'full' | 'minimal' | 'off';
export type MessageKind = 'advice' | 'feedback' | 'speech' | 'system' | 'action' | 'terminal' | 'scene';

export function shows(mode: HintMode, kind: MessageKind) {
  if (kind === 'terminal' || kind === 'scene') return false;
  if (kind === 'advice') return mode === 'full';
  if (kind === 'feedback') return mode !== 'off';
  return true;
}

export function message(g: Game, mode: HintMode, ready: boolean, previous: boolean) {
  if (!ready) return 'Прибытие на склад…';
  if (g.time < g.reportUntil) {
    const caller = g.reportBy ? g.watch : g.patrolGuard;
    return caller?.inside === g.inReceiving && !g.inRelay && !g.changingFloor ? '' : g.report;
  }
  if (g.incoming) return shows(mode, 'feedback') ? 'Погоня · Охранник идёт через №10' : '';
  if (g.time < g.until && !(g.focus === 'case' && g.caseBehindDoor && g.entryHintUntil > g.time && !g.danger)) {
    if (!g.msg || !shows(mode, g.messageKind)) return '';
    return mode === 'full' ? g.msg : g.briefMessage;
  }
  return previous && !g.started ? 'Прошлый путь отмечен сиреневым' : '';
}

export function resultText(g: Game, mode: HintMode) {
  if (g.outcome === 'won') return 'Кейс доставлен.';
  const [fact, advice] = g.passAlarm
    ? ['Патрульный обнаружил пропажу карты №09', 'В следующий раз открой дверь до его возвращения или возьми запасную карту в приёмке.']
    : g.detained
    ? [g.reason, 'Попробуй свернуть за укрытие раньше.']
    : g.alarm
    ? ['Сработала сигнализация К-17', 'Поищи, откуда запитаны датчики.']
    : [g.reason, 'Попробуй изменить маршрут или отвлечь охранника.'];
  return fact + '.' + (shows(mode, 'advice') ? ' ' + advice : '');
}

// A guide can nominate an actionable fixture. Hide only the visual lesson,
// never change the action or its priority when comparing modes.
export function contextItem(g: Game, hint?: Hint) {
  const suggested = hint === 'step' ? undefined : hint;
  return g.focus ?? (g.readingDispatch ? 'computer' : suggested) ?? g.available.find(id =>
    (id !== 'lift' || g.cargo) && (id !== 'cart' || !g.cartMoved)
  );
}

export function objective(g: Game, mode: HintMode, descent = false) {
  const suggest = (step: string) => shows(mode, 'advice') ? step : 'Забери кейс К-17';
  return g.alarm
      ? 'Лифт заблокирован'
      : g.changingFloor
      ? !g.transit?.up ? 'Спуск в вентиляцию' : g.transit.id === 'duct' ? 'Подъём в приёмку' : 'Подъём на склад'
      : g.inReceiving
      ? !g.hasCard ? suggest('Найди запасной пропуск №09') : 'Вернись на склад'
      : g.inRelay
      ? g.circuit === 'off'
        ? 'Питание лазеров К-17 отключено'
        : suggest('Найди кабель лазеров К-17')
      : descent && g.near('service')
      ? 'Проверка спуска в B1'
      : g.departing
      ? 'Покидаем склад'
      : g.diagnosticLeft && g.parcel.kind === 'home'
      ? 'Забери кейс К-17'
      : g.cargo
      ? 'Доставь кейс в лифт'
      : g.parcel.kind === 'guard'
      ? 'К-17 у охранника'
      : g.parcel.kind === 'flight'
      ? 'Бросок через перила'
      : g.parcel.kind === 'floor'
      ? 'Забери К-17 с пола'
      : g.doorLocked && g.caseBehindDoor
      ? suggest('Забери кейс через перила')
      : g.canScanCard
      ? suggest('Приложи карту к двери 09')
      : 'Забери кейс К-17 и вернись в лифт';
}
