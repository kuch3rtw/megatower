import type { Item, Point } from '../world';
import type {
  CargoView, VaultView, EventsCommands, LiftView, LockerCommands, PassagesCommands, PassagesView, PlayerCommands,
  PlayerView, TargetsView, TheftCommands,
} from '../ports';
import type { ItemCommands, RouteRules, UseRules } from '../ports/commands';

type Orders = {
  readonly locked: boolean;
  readonly cargo: Pick<CargoView, 'parcel' | 'viaReader'>;
  readonly vault: Pick<VaultView, 'open' | 'shutterTravel'>;
  readonly locker: Pick<LockerCommands, 'leaveLocker'>;
  readonly player: Pick<PlayerView, 'hidden' | 'pos' | 'route'> &
    Pick<PlayerCommands, 'queueOrder' | 'select' | 'takeOrder'>;
  readonly targets: Pick<TargetsView, 'at' | 'canInteract'>;
  readonly lift: Pick<LiftView, 'ascending'>;
  readonly passages: Pick<PassagesView, 'transit' | 'waitingInside'> & Pick<PassagesCommands, 'exitTowards' | 'holdTunnel'>;
  readonly theft: Pick<TheftCommands, 'cancel'>;
  readonly events: Pick<EventsCommands, 'clearMessage' | 'note'>;
};
type Route = {
  plan(id: Item, command: RouteRules, append: boolean, requested: number): Point[] | undefined;
  approach(id: Item, command: RouteRules, append: boolean, requested: number): boolean;
  canUseFrom(id: Item, command: RouteRules, from: Point, requested: number): boolean;
};
type Execution = { use(id: Item, command: UseRules, magnet: boolean, dir: number): boolean };

export function itemOrders(g: Orders, commands: ItemCommands, route: Route, execution: Execution,
  hooks: { cancelOtherOrders(): void; clearEntryHint(): void }) {
  function label(id: Item) {
    return commands[id].label();
  }

  function approach(id: Item, append = false, requested = 0) {
    return route.approach(id, commands[id], append, requested);
  }

  function use(id: Item, magnet = false, dir = 0) {
    return execution.use(id, commands[id], magnet, dir);
  }

  function alreadyInReach(id: Item, requested: number) {
    return route.canUseFrom(id, commands[id], g.player.route.at(-1) ?? g.player.pos, requested);
  }

  const pickupLabel = 'Открыть №09 и забрать К-17';

  function planInteraction(selected: Item, paused: boolean) {
    const command = commands[selected];
    if (!g.targets.canInteract(selected) || command.canApproach?.() === false || command.ready?.() === false) return;
    if (selected === 'case' && g.cargo.viaReader) {
      const steps = route.plan('door', commands.door, paused, 0);
      if (steps) return { id: selected, steps, label: pickupLabel };
      return;
    }
    const id = command.redirect?.() ?? selected;
    const steps = !g.passages.waitingInside && alreadyInReach(id, 0) ? g.player.route : route.plan(id, commands[id], paused, 0);
    if (steps) return { id, steps, label: label(id) };
  }

  function interact(id: Item, paused = false, requested: -1 | 0 | 1 = 0, hideInside = false) {
    const { player, targets, passages, events } = g;
    const selected = commands[id];
    if (!targets.canInteract(id) || g.locked || selected.canApproach?.() === false ||
        selected.ready?.() === false || selected.acceptOrder?.(requested) === false) return;

    hooks.cancelOtherOrders();
    if (selected.check?.('order') === false) return;
    const collectCase = id === 'case' && g.cargo.viaReader;
    id = collectCase ? 'door' : selected.redirect?.() ?? id;
    const command = commands[id];
    if (passages.waitingInside && !passages.exitTowards(targets.at(id), id)) return;
    if (passages.transit?.id === id) return;
    g.theft.cancel();
    if (player.hidden) {
      g.locker.leaveLocker(paused);
      if (command.exitsLocker) return;
    }

    // Preserve an existing plan if it already ends next to the item.
    if (!alreadyInReach(id, requested) &&
        !approach(id, paused, requested)) return;
    player.select(id);
    events.clearMessage();
    hooks.clearEntryHint();
    const dir = command.direction?.(player.route.at(-1) ?? player.pos, requested) ?? 0;
    player.queueOrder({
      id, state: command.switched?.() ?? false, dir, label: hideInside ? 'Затаиться' : label(id) + (dir ? ' ↘' : ''),
      ...(hideInside && { hideInside }),
      ...(collectCase && { collectCase, label: pickupLabel }),
    });
    if (!paused && !g.lift.ascending && !player.route.length) arrive();
  }

  function arrive() {
    const order = g.player.takeOrder();
    if (!order) return;
    if (order.collectCase) {
      // A guard may already have opened the shutter. Never toggle it shut.
      if (g.cargo.parcel.kind !== 'home') return;
      if (!g.vault.open) {
        if (order.state) {
          g.events.note('Проход закрылся. Выбери другой путь', 'feedback');
          return;
        }
        if (!use('door')) return;
      }
      if (g.vault.shutterTravel < 1) {
        g.player.queueOrder({ ...order, state: true });
        return;
      }
      // Only now is the inside path legal. A stop or a new order during
      // either leg clears the same queue as any other interaction.
      interact('case');
      return;
    }
    // A timer may have fired or a guard may have restored power en route.
    if ((commands[order.id].switched?.() ?? false) !== order.state) {
      g.events.note('Состояние изменилось. Выбери действие заново', 'feedback', 'Состояние изменилось');
      return;
    }
    if (use(order.id, false, order.dir) && order.id === 'tunnel' && order.hideInside)
      g.passages.holdTunnel();
  }

  const hideInTunnel = (paused = false) => interact('tunnel', paused, 0, true);
  return { label, planInteraction, approach, use, interact, arrive, hideInTunnel };
}
