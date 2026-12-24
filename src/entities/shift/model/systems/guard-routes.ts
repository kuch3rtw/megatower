import type { GuardHandle } from '../guard';
import type {
  HatchView, PatrolCommands, PatrolView, ReaderCommands, ReceivingDoorView, SecurityView,
  StationView, VaultView, WarehousePropsView,
} from '../ports';
import { dirs } from '../rooms';
import { Point, pt, pace, dist, angle, round, same, fixed, vault, threshold, liftWatchDuration, clear, path, liftPost, inside } from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly bay: Pick<StationView, 'divertingPatrol'>;
  readonly door10: Pick<ReceivingDoorView, 'hallTarget'>;
  readonly hatch: Pick<HatchView, 'approachingHatch' | 'hatchOpen'>;
  readonly patrol: Pick<PatrolView, 'mode' | 'target'> & Pick<PatrolCommands, 'assign'>;
  readonly patrolGuard: Pick<GuardHandle, 'pauseFor' | 'pos' | 'stop' | 'turn'>;
  readonly props: Pick<WarehousePropsView, 'barrel' | 'cart'>;
  readonly reader: Pick<ReaderCommands, 'guardDoor'>;
  readonly security: Pick<SecurityView, 'dispatchAlert'>;
  readonly vault: Pick<VaultView, 'open'>;
};

export class GuardRoutes extends SessionSystem<Dependencies> {
  returnStep(from: Point, stop: Point) {
    const g = this.context;
    if (!g.vault.open && vault(from) && !vault(stop)) {
      if (!same(from, inside)) return path(g, from, inside)?.[0];
      g.reader.guardDoor(true);
    }
    return path(g, from, stop)?.[0];
  }
  planStep(dt: number) {
    const g = this.context;
    // Stop on the rim instead of standing on the open grate.
    if (g.hatch.approachingHatch && g.hatch.hatchOpen && dist(g.patrolGuard.pos, fixed.service) === 1) {
      g.patrol.assign('search', fixed.service, 3.8);
      return;
    }
    // Watch from beside the opening. Leave the exit free and walk around the cargo.
    const goal = g.patrol.mode === 'checkExit' ? pt(g.patrol.target.x - 1, g.patrol.target.y) : round(g.patrol.target);
    const target = clear(g, goal)
      ? goal
      : dirs
          .map((d) => pt(goal.x + d.x, goal.y + d.y))
          .filter((t) => clear(g, t))
          .sort((a, b) => dist(a, g.patrolGuard.pos) - dist(b, g.patrolGuard.pos))[0];
    let next: Point | undefined;
    // Only a guard with a reason to enter unlocks the shutter from outside.
    if (
      !g.vault.open &&
      vault(g.patrolGuard.pos) !== vault(goal) &&
      (vault(g.patrolGuard.pos) ||
        g.patrol.mode === 'respond' ||
        g.patrol.mode === 'recover' ||
        g.patrol.mode === 'returnCase')
    ) {
      const handle = vault(g.patrolGuard.pos) ? inside : threshold;
      if (same(g.patrolGuard.pos, handle)) g.reader.guardDoor(true);
      else next = path(g, g.patrolGuard.pos, handle)?.[0];
    }
    // A landing inside the locked vault can be investigated from the railing.
    if (
      g.patrol.mode === 'investigate' &&
      !g.vault.open &&
      goal.x <= 3 &&
      goal.y <= 2 &&
      (g.patrolGuard.pos.x >= 4 || g.patrolGuard.pos.y >= 3)
    )
      next = path(g, g.patrolGuard.pos, pt(4, goal.y))?.[0];
    next ??= target && path(g, g.patrolGuard.pos, target)?.[0];
    if (!next) this.atDestination(goal, dt);
    return next;
  }

  private atDestination(goal: Point, dt: number) {
    const g = this.context;
    if (g.patrol.mode === 'respond') g.patrolGuard.turn(angle(g.patrolGuard.pos, g.door10.hallTarget), dt);
    else if (g.patrol.mode === 'intercept' && g.security.dispatchAlert && same(g.patrolGuard.pos, liftPost))
      g.patrol.assign('watchLift', liftPost, liftWatchDuration);
    else if (g.patrol.mode === 'checkExit' && same(g.patrolGuard.pos, goal)) g.patrolGuard.pauseFor(3.6 * pace);
    else if (g.patrol.mode === 'checkDoor') g.patrolGuard.pauseFor(2.2);
    else if (g.patrol.mode === 'seal') g.patrolGuard.pauseFor(0.72);
    else if (g.patrol.mode === 'recover' && same(g.patrolGuard.pos, goal)) g.patrolGuard.pauseFor(0.95);
    else if (g.patrol.mode === 'returnCase' && same(g.patrolGuard.pos, goal)) g.patrolGuard.pauseFor(0.8);
    else if (g.patrol.mode === 'patrol') g.patrolGuard.pauseFor(g.patrolGuard.stop.wait);
    else if (g.patrol.mode === 'repair') g.patrolGuard.pauseFor(3.6);
    else if (g.bay.divertingPatrol && same(g.patrolGuard.pos, liftPost))
      g.patrol.assign('inspect', fixed.lift, 6 * pace);
    else if (g.patrol.mode === 'investigate' && same(goal, g.props.cart) && dist(g.patrolGuard.pos, goal) === 1)
      g.patrol.assign('inspect', goal, 4);
    else g.patrol.assign('search', g.patrolGuard.pos, 3.8);
  }
}
