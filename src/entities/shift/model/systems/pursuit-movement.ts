import { movePursuit } from '../guard-actions';
import type { GuardHandle, GuardView } from '../guard';
import type { GuardRoutesCommands, PatrolCommands, VaultView, WarehousePropsView } from '../ports';
import type { ReceivingWatch } from '../receiving-watch';
import { bay as receivingLayout } from '../rooms';
import { Point, stride, passable, path } from '../world';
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
    return movePursuit(owner, goal, visible, urgent, dt,
      (cell, target) => owner.inside ? receivingLayout.route(cell, target)?.[0] :
        urgent && g.linked ? g.guardRoutes.returnStep(cell, target) : path(g, cell, target)?.[0],
      (from,to) => owner.inside || passable(g, from, to));
  }
}
