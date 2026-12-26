import type {
  CargoCommands, CargoView, EventsCommands, LaddersCommands, LiftCommands, LockerCommands,
  PassagesCommands, PlayerView, SecurityCommands, SecurityView, VaultCommands, VaultView,
  WarehousePropsCommands, WarehousePropsView,
} from '../ports';
import type { ItemCommands } from '../ports/commands';

type PropsContext = {
  readonly props: Pick<WarehousePropsView, 'canRoll' | 'canShiftBarrel' | 'cart' | 'power' | 'pushDirection' | 'radioAt'> &
    Pick<WarehousePropsCommands, 'roll' | 'shiftBarrel' | 'togglePower' | 'toggleRadio'>;
  readonly events: Pick<EventsCommands, 'respond'>;
  readonly player: Pick<PlayerView, 'pos'>;
};

function props(g: PropsContext): Pick<ItemCommands, 'barrel' | 'cart' | 'radio' | 'light'> {
  return {
    barrel: {
      label: () => 'Сдвинуть бочку',
      canApproach: () => g.props.canShiftBarrel,
      execute: () => g.props.shiftBarrel() && 'scrape',
    },
    cart: {
      ownEffect: true,
      label: () => 'Толкнуть',
      direction: (from, requested) => g.props.pushDirection(from, requested),
      acceptOrder(requested) {
        if (requested > 0) return false;
        if (g.props.canRoll(-1)) return true;
        g.events.respond('cart', 'blocked', g.props.cart.x <= 3 ? 'Конец рельса' : 'Путь занят');
        return false;
      },
      canPull(p) {
        if (g.player.pos.x < p.x) return true;
        g.events.respond('cart', 'blocked', 'Только влево');
        return false;
      },
      blocked() {
        g.events.respond('cart', 'blocked', 'Путь занят');
        return true;
      },
      execute: (p, magnet, dir) => g.props.roll(p, magnet, dir) && 'cart',
    },
    radio: {
      label: () => g.props.radioAt ? 'Отменить таймер' : 'Завести на 4 с',
      switched: () => !!g.props.radioAt,
      execute() {
        g.props.toggleRadio();
        return 'power';
      },
    },
    light: {
      label: () => g.props.power ? 'Погасить свет' : 'Включить свет',
      switched: () => g.props.power,
      execute() {
        g.props.togglePower();
        return 'power';
      },
    },
  };
}

type AccessContext = {
  readonly vault: Pick<VaultView, 'canOperateVault' | 'canScanCard' | 'open'> & Pick<VaultCommands, 'operateVault'>;
  readonly security: Pick<SecurityView, 'canDiagnose' | 'diagnosticLeft'> &
    Pick<SecurityCommands, 'diagnose' | 'explainEntry'>;
  readonly events: Pick<EventsCommands, 'note'>;
};

function access(g: AccessContext): Pick<ItemCommands, 'door' | 'computer'> {
  return {
    door: {
      label: () => g.vault.open ? 'Закрыть дверь' : g.vault.canScanCard ? 'Приложить карту' : 'Нужен пропуск №09',
      switched: () => g.vault.open,
      check() {
        if (g.vault.canOperateVault) return true;
        g.security.explainEntry();
        return false;
      },
      execute(_, magnet) {
        const scan = !magnet && g.vault.canScanCard;
        return g.vault.operateVault(scan, magnet) && { sound: 'power', scan };
      },
    },
    computer: {
      label: () => g.security.canDiagnose ? 'Диагностика · 8 с' : 'Открыть накладную',
      check(phase) {
        if (phase === 'use' || !g.security.diagnosticLeft) return true;
        g.events.note('Диагностика уже идёт');
        return false;
      },
      execute: () => g.security.diagnose() && {
        sound: 'terminal', record: g.security.diagnosticLeft ? 'Диагностика К-17' : undefined,
      },
    },
  };
}

type PassagesContext = {
  readonly passages: Pick<PassagesCommands, 'begin'>;
  readonly cargo: Pick<CargoView, 'acrossRail' | 'carried'>;
  readonly props: Pick<WarehousePropsView, 'canService'>;
  readonly ladders: Pick<LaddersCommands, 'changeFloor'>;
};

function passages(g: PassagesContext): Pick<ItemCommands, 'service' | 'rail' | 'tunnel'> {
  return {
    service: {
      label: () => 'Спуститься',
      canApproach: () => g.props.canService,
      execute() {
        g.ladders.changeFloor();
        return 'transition';
      },
    },
    tunnel: {
      label: () => g.cargo.carried ? 'Протолкнуть кейс' : 'Проползти',
      execute: () => g.passages.begin('tunnel') && 'transition',
    },
    rail: {
      label: () => g.cargo.carried ? 'Перебросить кейс' : g.cargo.acrossRail ? 'Прыгнуть за К-17' : 'Прыгнуть',
      execute: () => g.passages.begin('rail') && 'transition',
    },
  };
}

type CommandContext = PropsContext & AccessContext & PassagesContext & {
  readonly cargo: Pick<CargoView, 'canPickUp' | 'parcel'> & Pick<CargoCommands, 'pickUp'>;
  readonly player: Pick<PlayerView, 'hidden' | 'queued' | 'route'>;
  readonly lift: Pick<LiftCommands, 'use'>;
  readonly locker: Pick<LockerCommands, 'toggleLocker'>;
};

export function createCommands(g: CommandContext): ItemCommands {
  return {
    ...props(g),
    ...access(g),
    ...passages(g),
    case: {
      label: () => 'Забрать кейс',
      ready: () => g.cargo.canPickUp,
      redirect: () => g.cargo.acrossRail && !g.player.route.length ? 'rail' : undefined,
      blocked() {
        if (g.player.queued?.id !== 'rail' || g.cargo.parcel.kind !== 'home') return false;
        g.events.note('Коснись кейса после прыжка', 'advice');
        return true;
      },
      execute() {
        g.cargo.pickUp();
        return 'coin';
      },
    },
    locker: {
      exitsLocker: true,
      label: () => g.player.hidden ? 'Выйти из шкафа' : 'Спрятаться',
      execute: () => g.locker.toggleLocker() && 'power',
    },
    lift: {
      label: () => 'Уехать',
      acceptOrder: () => g.cargo.carried,
      switched: () => g.cargo.carried,
      execute: () => g.lift.use(),
    },
  };
}
