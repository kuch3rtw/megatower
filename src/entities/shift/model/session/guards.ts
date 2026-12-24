import type { GuardObservation, Observation } from '../guard';
import type { WatchContext } from '../receiving-watch';
import type { Outcome } from '../world';

type GuardPhase = WatchContext & {
  readonly outcome: Outcome;
  readonly patrolGuard: { observe(context: Observation, dt: number): GuardObservation };
  readonly response: { react(observation: GuardObservation, dt: number): void };
  readonly watch?: { tick(context: WatchContext, dt: number): void };
  readonly bay: { resolveOrders(): void };
};

export function advanceGuards(g: GuardPhase, dt: number) {
  g.response.react(g.patrolGuard.observe(g, dt), dt);
  if (g.outcome) return;
  if (g.watch) {
    g.watch.tick(g, dt);
    if (g.outcome) return;
    g.bay.resolveOrders();
  }
}
