import type { GuardHandle, GuardView } from '../guard';
import type { GuardRoutesCommands, PatrolCommands, VaultView, WarehousePropsView } from '../ports';
import type { ReceivingWatch } from '../receiving-watch';
import { bay as receivingLayout } from '../rooms';
import { Point, pt, pace, round, same, stride, passable, path, advance } from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly guardRoutes: Pick<GuardRoutesCommands, 'returnStep'>;
  readonly guards: readonly Pick<GuardView, 'crossing' | 'pursuit'>[];
  readonly linked: boolean;
  readonly patrol: Pick<PatrolCommands, 'resume'>;
  readonly patrolGuard: Pick<GuardHandle, 'endPursuit'>;
  readonly props: Pick<WarehousePropsView, 'barrel' | 'cart'>;
  readonly time: number;
  readonly vault: Pick<VaultView, 'open'>;
  readonly watch?: GuardHandle & Pick<ReceivingWatch, 'open'>;
};

export class PursuitMovement extends SessionSystem<Dependencies> {
  cross(owner: GuardHandle, dt: number) {
    const g = this.context;
    const chase = owner.pursuit;
    if (!chase) return;
    const duration = stride / (chase.home ? owner.route.speed : 3.35);
    if (!chase.crossing) {
      if (g.guards.some(npc => npc !== owner && (npc.crossing || npc.pursuit?.crossing))) return;
      owner.beginCrossing(duration);
      g.watch!.open(g.time, duration);
    }
    if (!owner.advanceCrossing(dt, duration, owner === g.watch)) return;
    if (chase.home) {
      g.patrolGuard.endPursuit();
      g.patrol.resume();
    }
  }
  move(owner: GuardHandle, goal: Point, visible: boolean, urgent: boolean, dt: number) {
    const g = this.context;
    const chase = owner.pursuit;
    if (!chase) return false;
    const { pos: here, inside: bay } = owner;
    // Slow down to check the corner when the runner slips out of sight.
    if (!visible && !urgent && chase.lost < .38 * pace) return true;
    if (!chase.next) {
      const cell = round(here);
      if (!same(cell, here)) owner.planPursuitStep(cell);
      else if (urgent || chase.lost < 3 * pace) {
        owner.planPursuitStep(bay ? receivingLayout.route(cell, goal)?.[0] :
          urgent && g.linked ? g.guardRoutes.returnStep(cell, goal) : path(g, cell, goal)?.[0]);
      }
    }
    if (chase.next) {
      const q = chase.next;
      if (!bay && !passable(g, here, q)) {
        // A door or a moved cart can invalidate the next tile mid-stride.
        owner.planPursuitStep(same(here, round(here))
          ? undefined
          : pt(q.x + Math.sign(here.x - q.x), q.y + Math.sign(here.y - q.y)));
        return true;
      }
      const p = advance(here, q, dt * (chase.home ? 1.55 : visible || urgent ? 4.65 : 1.95));
      owner.advancePursuit(p, same(p, q));
      return true;
    }
    return false;
  }
}
