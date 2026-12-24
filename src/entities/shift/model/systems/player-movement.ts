import type {
  CargoView, DevicesView, EventsCommands, ItemOrder, LockerCommands, OrdersCommands,
  PassagesCommands, PassagesView, RoutesView, SecurityCommands, VentilationView,
} from '../ports';
import { Point, pt, dist, Item, pi } from '../world';
import { SessionSystem } from './mission-system';

type MovementContext = {
  readonly locked: boolean;
  readonly cargo: Pick<CargoView, 'carried'>;
  readonly events: Pick<EventsCommands, 'clearMessage' | 'note'>;
  readonly passages: Pick<PassagesView, 'beforeVault' | 'transit' | 'waitingInside' | 'exitFor'> &
    Pick<PassagesCommands, 'cancelVaultJump' | 'exitTowards'>;
  readonly security: Pick<SecurityCommands, 'explainEntry'>;
  readonly ventilation: Pick<VentilationView, 'changingFloor' | 'inside'>;
  readonly devices: Pick<DevicesView, 'cutting'>;
  readonly routes: Pick<RoutesView, 'blockedByVault' | 'clear' | 'prefix' | 'walkRoute'>;
  readonly locker: Pick<LockerCommands, 'leaveLocker'>;
  readonly orders: Pick<OrdersCommands, 'cancelRoom' | 'cancelTasks' | 'clearEntryHint'>;
};

export class PlayerMovement extends SessionSystem<MovementContext> {
  pos = pt(6, 7);
  facing = pi;
  route: Point[] = [];
  focus?: Item;
  queued?: ItemOrder;
  quiet = false;
  hidden = false;
  leavingLocker = false;
  trail = [this.pos];
  get quietSpeed() { return 1.94 * (this.context.cargo.carried ? .82 : 1); }
  get walkSpeed() {
    const g = this.context;
    return g.ventilation.inside || this.quiet ? this.quietSpeed : 3.35 * (g.cargo.carried ? .82 : 1);
  }
  stop() {
    const g = this.context;
    g.orders.cancelRoom();
    if (g.ventilation.changingFloor || g.devices.cutting) return;
    g.orders.cancelTasks();
    if (g.passages.beforeVault) {
      g.passages.cancelVaultJump();
      this.route = [];
      g.events.note('Рэн остался у перил');
    }
    this.leavingLocker = false;
    this.route = g.routes.prefix(false);
    this.focus = undefined;
    this.queued = undefined;
  }
  planWalk(to: Point, paused = false) {
    const g = this.context;
    const exit = g.passages.waitingInside && g.passages.exitFor(to);
    const keep = exit ? [exit] : g.routes.prefix(paused);
    const from = keep.at(-1) ?? this.pos;
    const steps = g.routes.walkRoute(from, to);
    if (!steps) return;
    // A turn back along the same edge can begin immediately, even mid-step.
    const reverse = !g.passages.transit && !paused && keep.length && steps.length && dist(this.pos, steps[0]) < 1;
    return reverse ? steps : [...keep, ...steps];
  }
  go(to: Point, paused = false) {
    const g = this.context;
    if (g.locked || g.ventilation.changingFloor || g.devices.cutting) return false;
    if (g.passages.waitingInside && (!g.routes.clear(to) || !g.passages.exitTowards(to))) return false;
    if (this.hidden) {
      g.locker.leaveLocker(paused);
      // A tap on the backdrop or on scenery still brings Ren out.
      if (!g.routes.clear(to)) return true;
    }
    const route = this.planWalk(to, paused);
    if (!route) {
      if (g.routes.blockedByVault(to)) g.security.explainEntry();
      else g.events.note('Здесь нет прохода');
      return false;
    }
    g.orders.cancelRoom();
    this.route = route;
    g.orders.cancelTasks();
    g.orders.clearEntryHint();
    this.queued = undefined;
    this.focus = undefined;
    g.events.clearMessage();
    return true;
  }

  face(heading: number) { this.facing = heading; }
  toggleQuiet() { this.quiet = !this.quiet; }
  toggleHiding() { this.hidden = !this.hidden; }
  exitLocker(paused: boolean) {
    this.leavingLocker = paused;
    if (!paused) this.hidden = false;
  }

  relocate(to: Point, record = false) {
    this.pos = to;
    if (record) this.trail.push(to);
  }

  headTo(to?: Point) { this.route = to ? [to] : []; }
  finishStep(target: Point, record: boolean) {
    this.route.shift();
    if (record) this.trail.push(target);
  }

  select(item?: Item) { this.focus = item; }
  approachItem(item: Item, route: Point[]) {
    this.route = route;
    this.focus = item;
    this.queued = undefined;
  }

  queueOrder(order: ItemOrder) { this.queued = order; }
  takeOrder() {
    const order = this.queued;
    this.queued = undefined;
    return order;
  }

  cancelItem(item?: Item) {
    if (!item || this.focus === item) this.focus = undefined;
    if (!item || this.queued?.id === item) this.queued = undefined;
  }

  startAt(pos: Point) { this.pos = pos; this.trail = [pos]; }

  restoreForForecast(source: this) {
    this.pos = source.pos;
    this.facing = source.facing;
    this.focus = source.focus;
    this.quiet = source.quiet;
    // Predict the patrol without executing Ren's pending actions or revealing him.
    this.hidden = true;
    this.leavingLocker = false;
    this.queued = undefined;
    this.route.length = 0;
    this.trail.length = 0;
  }
}
