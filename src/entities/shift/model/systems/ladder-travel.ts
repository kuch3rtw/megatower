import type {
  ChaseView, EquipmentCommands, EventsCommands, PassagesCommands, PlayerCommands, PlayerView,
  ReceivingDoorView, VentilationView, WarehousePropsCommands, WarehousePropsView,
} from '../ports';
import { pace, fixed, relay, pi, duct } from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly chase: Pick<ChaseView, 'local'>;
  readonly door10: Pick<ReceivingDoorView, 'inside'>;
  readonly equipment: Pick<EquipmentCommands, 'disableOptic'>;
  readonly events: Pick<EventsCommands, 'clearEffect' | 'note' | 'play'>;
  readonly passages: Pick<PassagesCommands, 'beginClimb'>;
  readonly patrolGuard: { readonly visible: boolean };
  readonly player: Pick<PlayerView, 'pos'> & Pick<PlayerCommands, 'face' | 'headTo' | 'select'>;
  readonly props: Pick<WarehousePropsView, 'barrel'> & Pick<WarehousePropsCommands, 'shiftBarrel'>;
  readonly time: number;
  readonly ventilation: Pick<VentilationView, 'inside'>;
  readonly watch?: { readonly visible: boolean };
};

export class LadderTravel extends SessionSystem<Dependencies> {
  changeFloor(bay = false) {
    const g = this.context;
    const to = bay ? (g.ventilation.inside ? duct.bay : relay.duct) : relay.exit;
    g.passages.beginClimb({
      id: bay ? 'duct' : 'service', up: g.ventilation.inside, from: g.player.pos, to,
      t: g.time, duration: 2.45 * pace,
    });
    g.player.headTo(to);
    g.player.face(-pi / 2);
    g.events.clearEffect();
    g.player.select();
    g.equipment.disableOptic();
    g.events.play('vent');
  }
  exit(order: 'duct' | 'exit') {
    const g = this.context;
    if (order === 'duct') {
      if (g.door10.inside && (g.patrolGuard.visible || g.watch?.visible || g.chase.local)) {
        g.events.note('Сначала скройся от охраны', 'feedback', 'Рэн на виду');
        return;
      }
      this.changeFloor(true);
    } else if (order === 'exit') {
      // The drum must physically move before the hatch can swing up.
      if (g.props.barrel === fixed.service) {
        if (g.props.shiftBarrel()) g.events.play('scrape');
        return;
      }
      this.changeFloor();
    }
  }
}
