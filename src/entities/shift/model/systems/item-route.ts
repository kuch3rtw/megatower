import type {
  EventsCommands, PassagesView, PlayerCommands, PlayerView, ReceivingDoorView, RoutesView, SecurityCommands,
  StationCommands, TargetsView,
} from '../ports';
import { bay, hall } from '../rooms';
import type { Item, Point } from '../world';
import type { RouteRules } from '../ports/commands';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly bay: Pick<StationCommands, 'cancelPickupAndOrder'>;
  readonly door10: Pick<ReceivingDoorView, 'inside'>;
  readonly routes: Pick<RoutesView, 'prefix' | 'walkRoute'>;
  readonly events: Pick<EventsCommands, 'clearMessage'>;
  readonly locked: boolean;
  readonly player: Pick<PlayerView, 'pos' | 'queued' | 'route'> & Pick<PlayerCommands, 'approachItem' | 'select'>;
  readonly security: Pick<SecurityCommands, 'explainEntry'>;
  readonly targets: Pick<TargetsView, 'canInteract' | 'near' | 'at'>;
  readonly passages: Pick<PassagesView, 'waitingInside' | 'exitFor'>;
};

export class ItemRoute extends SessionSystem<Dependencies> {
  canUseFrom(id: Item, command: RouteRules, from: Point, requested: number) {
    return this.context.targets.near(id, from) && (!command.direction || !!command.direction(from, requested));
  }

  plan(id: Item, command: RouteRules, append: boolean, requested: number) {
    const { routes, player, targets, door10 } = this.context;
    const exit = this.context.passages.waitingInside && this.context.passages.exitFor(targets.at(id), id);
    if (this.context.passages.waitingInside && !exit) return;
    const keep = exit ? [exit] : routes.prefix(append);
    const from = keep.at(-1) ?? player.pos;
    const layout = door10.inside ? bay : hall;
    let best: Point[] | undefined;
    for (const p of layout.tiles) {
      if (!this.canUseFrom(id, command, p, requested)) continue;
      const steps = routes.walkRoute(from, p);
      if (steps && (!best || steps.length < best.length)) best = steps;
    }
    return best && [...keep, ...best];
  }

  approach(id: Item, command: RouteRules, append = false, requested = 0) {
    const { bay: station, events, locked, player, security, targets } = this.context;
    station.cancelPickupAndOrder();
    if (!targets.canInteract(id) || locked || command.canApproach?.() === false) return false;

    const path = this.plan(id, command, append, requested);
    if (!path) {
      if (!player.route.length && !player.queued) player.select(id);
      if (!command.blocked?.()) security.explainEntry();
      return false;
    }
    player.approachItem(id, path);
    events.clearMessage();
    return true;
  }
}
