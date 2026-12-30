import { stepNoise } from '../guard-actions';
import type { GuardView } from '../guard';
import type {
  EventsCommands, PassagesCommands, PassagesView, PlayerCommands, PlayerView, ReceivingDoorView,
  TheftView, VaultView, VentilationView, VisionView, WarehousePropsView, ZoneView,
} from '../ports';
import { type Point, dist, same, round, passable, angle, ductPosition } from '../world';
import { walkStep } from '../walk';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly player: Pick<PlayerView, 'pos' | 'queued' | 'quiet' | 'route' | 'walkSpeed'> &
    Pick<PlayerCommands, 'face' | 'finishStep' | 'headTo' | 'relocate' | 'stop'>;
  readonly passages: Pick<PassagesView, 'transit'> & Pick<PassagesCommands, 'cross'>;
  readonly door10: Pick<ReceivingDoorView, 'inside' | 'progress'>;
  readonly vault: Pick<VaultView, 'open'>;
  readonly vision: Pick<VisionView, 'danger'>;
  readonly patrolGuard: Pick<GuardView, 'inside' | 'pos'>;
  readonly zone: Pick<ZoneView, 'receiving' | 'warehouse'>;
  readonly theft: Pick<TheftView, 'behindGuard'>;
  readonly events: Pick<EventsCommands, 'noise' | 'note' | 'play'>;
  readonly props: Pick<WarehousePropsView, 'barrel' | 'cart' | 'muffled'>;
  readonly ventilation: Pick<VentilationView, 'inside'>;
};

export class PlayerSteps extends SessionSystem<Dependencies> {
  step(before: number, dt: number) {
    const g = this.context;
    if (g.passages.transit) return g.passages.cross(before);
    const player = g.player;
    const target = player.route[0];
    if (!target || g.door10.progress !== 1) return;
    if (g.zone.warehouse && this.blocked(target)) return;

    const {pos: next, heading, arrived} = walkStep(player.pos, target, dt, player.walkSpeed);
    // Follow rendered displacement on either bend of the duct.
    if (next.x !== player.pos.x || next.y !== player.pos.y)
      player.face(g.ventilation.inside ? angle(ductPosition(player.pos), ductPosition(next)) : heading);
    player.relocate(next);
    if (arrived) this.arrive(target);
  }

  private blocked(target: Point) {
    const g = this.context;
    const { player, patrolGuard } = g;
    const door = player.queued?.id === 'door';
    const desk = player.queued?.id === 'computer' && player.route.length === 1;
    // A quiet approach can stop short. Passing through a guard still counts as contact.
    if (player.quiet && !g.vision.danger && !patrolGuard.inside && dist(target, patrolGuard.pos) < 0.8 &&
        same(player.pos, round(player.pos)) &&
        (door || desk || (!player.queued && player.route.length === 1 && g.theft.behindGuard))) {
      player.stop();
      if (door) g.events.note('Охранник у двери. Дай ему отойти', 'feedback', 'Охранник у двери');
      if (desk) g.events.note('Охранник за компьютером');
      return true;
    }
    if (passable(g, player.pos, target)) return false;
    player.headTo();
    player.stop();
    g.events.note('Проход закрылся. Выбери другой путь', 'feedback', 'Проход закрылся');
    return true;
  }

  private arrive(target: Point) {
    const { player, zone, events, props, door10 } = this.context;
    player.finishStep(target, zone.warehouse);
    events.play('step');
    const radius = stepNoise(player.quiet, !door10.inside && target.y === 5);
    if (radius && (zone.receiving || (zone.warehouse && !props.muffled(target))))
      events.noise(target, radius, door10.inside);
  }
}
