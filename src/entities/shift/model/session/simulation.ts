import type { LockerCommands, PlayerView, ReceivingDoorView } from '../ports';
import type { Outcome } from '../world';

type WorldPhase = {
  readonly bay: { dispatch(): void };
  readonly security: { step(before: number, dt: number): void; resolveAlarm(): void };
  readonly props: { playRattle(before: number): void; ringRadio(): void };
  readonly cargo: { land(): void };
  readonly equipment: { landBolt(before: number): void };
  readonly player: Pick<PlayerView, 'leavingLocker'>;
  readonly locker: Pick<LockerCommands, 'leaveLocker'>;
  readonly steps: { step(before: number, dt: number): void };
  readonly ventilation: { step(): void };
};

function advanceWorld(g: WorldPhase, before: number, dt: number) {
  g.bay.dispatch();
  g.security.step(before, dt);
  g.props.playRattle(before);
  g.cargo.land();
  g.equipment.landBolt(before);
  if (g.player.leavingLocker) g.locker.leaveLocker(false);
  g.props.ringRadio();
  g.steps.step(before, dt);
  g.ventilation.step();
  g.security.resolveAlarm();
}

type OrdersPhase = {
  readonly radio: { deliverCall(): void };
  readonly door10: Pick<ReceivingDoorView, 'crossingRequested'>;
  readonly player: Pick<PlayerView, 'route' | 'queued'>;
  readonly transfer: { crossReceiving(): void };
  readonly actions: { arrive(): void };
};

function resolveOrders(g: OrdersPhase) {
  g.radio.deliverCall();
  if (g.door10.crossingRequested && !g.player.route.length) g.transfer.crossReceiving();
  if (g.player.queued && !g.player.route.length) g.actions.arrive();
}

type PatrolPhase = {
  readonly locked: boolean;
  readonly watch?: { readonly talking: boolean };
  readonly patrolGuard: { readonly pursuit?: object };
  readonly patrol: { step(dt: number): void };
  readonly reader: { updateReader(): void };
  readonly theft: { check(): void };
};

function advancePatrol(g: PatrolPhase, dt: number) {
  if (!g.locked && !g.watch?.talking && !g.patrolGuard.pursuit) g.patrol.step(dt);
  g.reader.updateReader();
  if (!g.locked) g.theft.check();
}

type Simulation = WorldPhase & OrdersPhase & PatrolPhase & { readonly outcome: Outcome };

// A terminal result cuts off the remaining phases, including deferred orders.
export function simulate<T extends Simulation>(
  g: T, before: number, dt: number, advanceGuards: (session: T, dt: number) => void,
) {
  advanceWorld(g, before, dt);
  if (g.outcome) return;
  advanceGuards(g, dt);
  if (g.outcome) return;
  resolveOrders(g);
  advancePatrol(g, dt);
}
