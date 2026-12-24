import type { GuardView, Recognition } from '../guard';
import type { PlayerView, StationView, VaultView, WarehousePropsView } from '../ports';
import { bay as receivingLayout, hall } from '../rooms';
import { type Outcome, Point, ray, bayLine } from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = Recognition & {
  readonly bay: Pick<StationView, 'baySight'>;
  readonly vault: Pick<VaultView, 'open'>;
  readonly player: Pick<PlayerView, 'hidden' | 'pos' | 'quiet'>;
  readonly props: Pick<WarehousePropsView, 'barrel' | 'cart'>;
  readonly patrolGuard: GuardView;
  readonly outcome: Outcome;
};

export class GuardPerception extends SessionSystem<Dependencies> {
  seen = 0;
  get range() { return this.context.patrolGuard.rangeFor(this.context); }
  get spread() { return this.context.patrolGuard.spreadFor(this.context); }
  line(guard: GuardView, p: Point, sight: boolean, ignore?: Point) {
    const g = this.context;
    if (guard.inside) return sight ? g.bay.baySight(guard.pos, p) : bayLine(guard.pos, p, true);
    return ray(g, guard.pos, p, ignore, sight);
  }
  visibleTo(guard: GuardView, p: Point, sight = true, ignore?: Point) {
    return guard.inSector(this.context, p) && this.line(guard, p, sight, ignore);
  }
  reach(guard: GuardView, p: Point) {
    const blocked = (guard.inside ? receivingLayout : hall).crossesRail(guard.pos, p);
    return !blocked && this.line(guard, p, false);
  }
  seesInBay(p: Point) {
    const g = this.context;
    return g.patrolGuard.inside && this.visibleTo(g.patrolGuard, p);
  }
  sees(p: Point, ignoreCart = false, player = true) {
    const g = this.context;
    return !g.patrolGuard.inside && this.visibleTo(g.patrolGuard, p, player, ignoreCart ? g.props.cart : undefined);
  }
  coveredByCart(p: Point) {
    return this.sees(p, true) && !this.sees(p);
  }
  get canDuckOutOfSight() {
    const g = this.context;
    return this.danger && !g.player.quiet && !ray(g, g.patrolGuard.pos, g.player.pos);
  }
  get danger() {
    const g = this.context;
    return g.patrolGuard.visible && !g.player.hidden && !g.outcome;
  }
  get recognitionTime() { return this.context.patrolGuard.recognitionTime(this.context); }

  recordSighting() { this.seen++; }

  restoreForForecast(source: this) {
    this.seen = source.seen;
  }
}
