import type { Item, Point } from '../world';
import type {
  EventsCommands, LiftView, LockerCommands, PassagesCommands, PassagesView, PlayerCommands,
  PlayerView, TargetsView, TheftCommands,
} from '../ports';
import type { ItemCommands, RouteRules, UseRules } from '../ports/commands';

type Orders = {
  readonly locked: boolean;
  readonly locker: Pick<LockerCommands, 'leaveLocker'>;
  readonly player: Pick<PlayerView, 'hidden' | 'pos' | 'route'> &
    Pick<PlayerCommands, 'queueOrder' | 'select' | 'takeOrder'>;
  readonly targets: Pick<TargetsView, 'at' | 'canInteract'>;
  readonly lift: Pick<LiftView, 'ascending'>;
  readonly passages: Pick<PassagesView, 'transit' | 'waitingInside'> & Pick<PassagesCommands, 'exitTowards'>;
  readonly theft: Pick<TheftCommands, 'cancel'>;
  readonly events: Pick<EventsCommands, 'clearMessage' | 'note'>;
};
type Route = {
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

  function interact(id: Item, paused = false, requested: -1 | 0 | 1 = 0) {
    const { player, targets, passages, events } = g;
    const selected = commands[id];
    if (!targets.canInteract(id) || g.locked || selected.canApproach?.() === false ||
        selected.ready?.() === false || selected.acceptOrder?.(requested) === false) return;

    hooks.cancelOtherOrders();
    if (selected.check?.('order') === false) return;
    id = selected.redirect?.() ?? id;
    const command = commands[id];
    if (passages.waitingInside && !passages.exitTowards(targets.at(id))) return;
    if (passages.transit?.id === id) return;
    g.theft.cancel();
    if (player.hidden) {
      g.locker.leaveLocker(paused);
      if (command.exitsLocker) return;
    }

    // Preserve an existing plan if it already ends next to the item.
    if (!route.canUseFrom(id, command, player.route.at(-1) ?? player.pos, requested) &&
        !approach(id, paused, requested)) return;
    player.select(id);
    events.clearMessage();
    hooks.clearEntryHint();
    const dir = command.direction?.(player.route.at(-1) ?? player.pos, requested) ?? 0;
    player.queueOrder({
      id, state: command.switched?.() ?? false, dir, label: label(id) + (dir ? ' ↘' : ''),
    });
    if (!paused && !g.lift.ascending && !player.route.length) arrive();
  }

  function arrive() {
    const order = g.player.takeOrder();
    if (!order) return;
    // A timer may have fired or a guard may have restored power en route.
    if ((commands[order.id].switched?.() ?? false) !== order.state) {
      g.events.note('Состояние изменилось. Выбери действие заново', 'feedback', 'Состояние изменилось');
      return;
    }
    use(order.id, false, order.dir);
  }

  return { label, approach, use, interact, arrive };
}
