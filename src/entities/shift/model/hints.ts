import type { Outcome } from './world';
import type {
  CargoView, ChaseView, EventsView, LiftView, MessageKind, PassagesView, PlayerView, RadioView,
  ReceivingDoorView, SecurityView, TargetsView, VaultView, VentilationView, VisionView,
  WarehousePropsView,
} from './ports';
import type { Hint } from './guide';

export type HintMode = 'full' | 'minimal' | 'off';

export function shows(mode: HintMode, kind: MessageKind) {
  if (kind === 'terminal' || kind === 'scene') return false;
  if (kind === 'advice') return mode === 'full';
  if (kind === 'feedback') return mode !== 'off';
  return true;
}

type MessageState = {
  readonly cargo: Pick<CargoView, 'behindDoor'>;
  readonly chase: Pick<ChaseView, 'incoming'>;
  readonly door10: Pick<ReceivingDoorView, 'inside'>;
  readonly events: Pick<EventsView, 'briefMessage' | 'messageKind' | 'msg' | 'until'>;
  readonly patrolGuard: { readonly inside: boolean };
  readonly player: Pick<PlayerView, 'focus'>;
  readonly radio: Pick<RadioView, 'report' | 'reportBy' | 'reportUntil'>;
  readonly security: Pick<SecurityView, 'entryHintUntil'>;
  readonly started: boolean;
  readonly time: number;
  readonly ventilation: Pick<VentilationView, 'changingFloor' | 'inside'>;
  readonly vision: Pick<VisionView, 'danger'>;
  readonly watch?: { readonly inside: boolean };
};

export function message(g: MessageState, mode: HintMode, ready: boolean, previous: boolean) {
  if (!ready) return 'Прибытие на склад…';
  if (g.time < g.radio.reportUntil) {
    const caller = g.radio.reportBy ? g.watch : g.patrolGuard;
    return caller?.inside === g.door10.inside && !g.ventilation.inside && !g.ventilation.changingFloor ? '' : g.radio.report;
  }
  if (g.chase.incoming) return shows(mode, 'feedback') ? 'Погоня · Охранник идёт через №10' : '';
  if (g.time < g.events.until && !(g.player.focus === 'case' && g.cargo.behindDoor && g.security.entryHintUntil > g.time && !g.vision.danger)) {
    if (!g.events.msg || !shows(mode, g.events.messageKind)) return '';
    return mode === 'full' ? g.events.msg : g.events.briefMessage;
  }
  return previous && !g.started ? 'Прошлый путь отмечен сиреневым' : '';
}

type ResultTextState = {
  readonly chase: Pick<ChaseView, 'detained'>;
  readonly outcome: Outcome;
  readonly reason: string;
  readonly security: Pick<SecurityView, 'alarm' | 'passAlarm'>;
};

export function resultText(g: ResultTextState, mode: HintMode) {
  if (g.outcome === 'won') return 'Кейс доставлен.';
  const [fact, advice] = g.security.passAlarm
    ? ['Патрульный обнаружил пропажу карты №09', 'В следующий раз открой дверь до его возвращения или возьми запасную карту в приёмке.']
    : g.chase.detained
    ? [g.reason, 'Попробуй свернуть за укрытие раньше.']
    : g.security.alarm
    ? ['Сработала сигнализация К-17', 'Поищи, откуда запитаны датчики.']
    : [g.reason, 'Попробуй изменить маршрут или отвлечь охранника.'];
  return fact + '.' + (shows(mode, 'advice') ? ' ' + advice : '');
}

// A guide can nominate an actionable fixture. Hide only the visual lesson,
// never change the action or its priority when comparing modes.
type ContextItemState = {
  readonly cargo: Pick<CargoView, 'carried'>;
  readonly player: Pick<PlayerView, 'focus'>;
  readonly props: Pick<WarehousePropsView, 'cartMoved'>;
  readonly security: Pick<SecurityView, 'readingDispatch'>;
  readonly targets: Pick<TargetsView, 'available'>;
};

export function contextItem(g: ContextItemState, hint?: Hint) {
  const suggested = hint === 'step' ? undefined : hint;
  return g.player.focus ?? (g.security.readingDispatch ? 'computer' : suggested) ?? g.targets.available.find(id =>
    (id !== 'lift' || g.cargo.carried) && (id !== 'cart' || !g.props.cartMoved)
  );
}

type ObjectiveState = {
  readonly cargo: Pick<CargoView, 'behindDoor' | 'carried' | 'parcel'>;
  readonly door10: Pick<ReceivingDoorView, 'inside'>;
  readonly lift: Pick<LiftView, 'departing'>;
  readonly passages: Pick<PassagesView, 'transit'>;
  readonly security: Pick<SecurityView, 'alarm' | 'circuit' | 'diagnosticLeft'>;
  readonly targets: Pick<TargetsView, 'near'>;
  readonly vault: Pick<VaultView, 'canScanCard' | 'doorLocked' | 'hasCard'>;
  readonly ventilation: Pick<VentilationView, 'changingFloor' | 'inside'>;
};

export function objective(g: ObjectiveState, mode: HintMode, descent = false) {
  const suggest = (step: string) => shows(mode, 'advice') ? step : 'Забери кейс К-17';
  return g.security.alarm
      ? 'Лифт заблокирован'
      : g.ventilation.changingFloor
      ? !g.passages.transit?.up ? 'Спуск в вентиляцию' : g.passages.transit.id === 'duct' ? 'Подъём в приёмку' : 'Подъём на склад'
      : g.door10.inside
      ? !g.vault.hasCard ? suggest('Найди запасной пропуск №09') : 'Вернись на склад'
      : g.ventilation.inside
      ? g.security.circuit === 'off'
        ? 'Питание лазеров К-17 отключено'
        : suggest('Найди кабель лазеров К-17')
      : descent && g.targets.near('service')
      ? 'Проверка спуска в B1'
      : g.lift.departing
      ? 'Покидаем склад'
      : g.security.diagnosticLeft && g.cargo.parcel.kind === 'home'
      ? 'Забери кейс К-17'
      : g.cargo.carried
      ? 'Доставь кейс в лифт'
      : g.cargo.parcel.kind === 'guard'
      ? 'К-17 у охранника'
      : g.cargo.parcel.kind === 'flight'
      ? 'Бросок через перила'
      : g.cargo.parcel.kind === 'floor'
      ? 'Забери К-17 с пола'
      : g.vault.doorLocked && g.cargo.behindDoor
      ? suggest('Забери кейс через перила')
      : g.vault.canScanCard
      ? suggest('Приложи карту к двери 09')
      : 'Забери кейс К-17 и вернись в лифт';
}
