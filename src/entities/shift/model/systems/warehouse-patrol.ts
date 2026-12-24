import type { GuardHandle } from '../guard';
import type {
  CargoView, GuardRoutesCommands, HatchCommands, HatchView, ReceivingDoorView, WarehousePropsView,
} from '../ports';
import { Point, pt, angle, same, fixed, receivingDoor, liftWatchDuration, Mode, pi, rackHeading, entrance, pedestal } from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly delivery: boolean;
  readonly patrolGuard: Pick<GuardHandle, 'countDown' | 'pauseFor' | 'pos' | 'route' | 'stop' | 'sweep' | 'turn' | 'wait' | 'walkTo'>;
  readonly time: number;
  readonly cargo: Pick<CargoView, 'parcel'>;
  readonly door10: Pick<ReceivingDoorView, 'hallTarget'>;
  readonly guardRoutes: Pick<GuardRoutesCommands, 'planStep'>;
  readonly hatch: Pick<HatchView, 'checkingHatch' | 'guardingHatch' | 'searchingBelow'> &
    Pick<HatchCommands, 'holdSweep' | 'reset'>;
  readonly props: Pick<WarehousePropsView, 'power'>;
};
type Tasks = { updateAssignment(): void; finishTask(): void };

export class WarehousePatrol extends SessionSystem<Dependencies> {
  readonly #tasks: Tasks;
  constructor(context: Dependencies, tasks: Tasks) {
    super(context);
    this.#tasks = tasks;
  }

  mode: Mode = 'patrol';
  target = entrance.p;
  next?: Point;
  rackLead?: Point;
  get onRadio() {
    const g = this.context;
    return this.mode === 'report' || g.hatch.checkingHatch || (this.mode === 'intercept' && g.patrolGuard.wait > 0);
  }
  get busy() {
    const g = this.context;
    return (
      g.patrolGuard.wait > 0 &&
      (this.mode === 'inspect' ||
        this.mode === 'recover' ||
        this.mode === 'returnCase' ||
        this.mode === 'intercept' ||
        (this.mode === 'patrol' && !!g.patrolGuard.stop.busy))
    );
  }
  get checkingRack() {
    const g = this.context;
    return (
      this.mode === 'patrol' &&
      g.patrolGuard.stop === entrance &&
      g.time < 1.65 &&
      g.patrolGuard.wait > 0 &&
      same(g.patrolGuard.pos, entrance.p)
    );
  }
  assign(mode: Mode, goal: Point, wait = 0) {
    const g = this.context;
    g.hatch.reset(mode === 'aim' && this.mode === 'sweep');
    this.mode = mode;
    this.target = goal;
    g.patrolGuard.pauseFor(wait);
  }
  resume() {
    const g = this.context;
    if (g.cargo.parcel.kind === 'guard') this.assign('returnCase', g.delivery ? receivingDoor.hall : pedestal);
    else if (!g.props.power) this.assign('repair', pt(7, 1));
    else this.assign('patrol', g.patrolGuard.stop.p);
  }
  step(dt: number) {
    const g = this.context;
    if (this.mode === 'aim') {
      // Keep the next waypoint so an interrupted patrol resumes on the grid.
      const target = g.hatch.searchingBelow ? fixed.service : g.door10.hallTarget;
      g.patrolGuard.turn(angle(g.patrolGuard.pos, target), dt);
      return;
    }
    this.#tasks.updateAssignment();
    if (g.patrolGuard.wait > 0) {
      this.waitAtPost(dt);
      if (!g.patrolGuard.wait) this.#tasks.finishTask();
      return;
    }
    this.next ??= g.guardRoutes.planStep(dt);
    if (!this.next) return;
    const speed = this.mode === 'respond' ? 3.92 :
      this.mode === 'patrol' || this.mode === 'returnCase' ? g.patrolGuard.route.speed : 2.14;
    if (g.patrolGuard.walkTo(this.next, dt, speed, true)) this.next = undefined;
  }
  private waitAtPost(dt: number) {
    const g = this.context;
    const turn = (target: number) => g.patrolGuard.turn(target, dt);
    if (!g.hatch.holdSweep(dt)) g.patrolGuard.countDown(dt);
    if (this.mode === 'patrol' || this.mode === 'intercept')
      turn(this.checkingRack ? rackHeading : g.patrolGuard.stop.face);
    else if (this.mode === 'watchLift')
      turn(-0.75 * pi + 0.85 * Math.cos((2 * pi * g.patrolGuard.wait) / liftWatchDuration));
    else if (this.mode === 'inspect' || this.mode === 'checkExit') turn(angle(g.patrolGuard.pos, this.target));
    else if (g.hatch.guardingHatch)
      turn(angle(g.patrolGuard.pos, fixed.service));
    else if (this.mode === 'search') g.patrolGuard.sweep(dt);
    else if (this.mode === 'repair') turn(pi);
    else if (this.mode === 'seal') turn(pi);
    else if (this.mode === 'checkDoor' || this.mode === 'returnCase') turn(angle(g.patrolGuard.pos, g.delivery && this.mode === 'returnCase' ? receivingDoor.hall : fixed.case));
  }

  track(goal: Point) { this.target = goal; }
  clearWaypoint() { this.next = undefined; }
  rememberRackExit(exit?: Point) { this.rackLead = exit; }
  takeRackLead() {
    const exit = this.rackLead;
    this.rackLead = undefined;
    return exit;
  }

  restoreForForecast(source: this) {
    this.mode = source.mode;
    this.target = source.target;
    this.next = source.next;
    this.rackLead = source.rackLead;
  }
}
