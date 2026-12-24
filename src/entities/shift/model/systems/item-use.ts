import type {
  EquipmentCommands, EquipmentView, EventsCommands, LiftView, PlayerCommands, PlayerView,
  TargetsView,
} from '../ports';
import { angle, names, type Item } from '../world';
import type { UseRules } from '../ports/commands';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly targets: Pick<TargetsView, 'at' | 'canInteract' | 'near'>;
  readonly player: Pick<PlayerView, 'hidden' | 'pos' | 'route'> & Pick<PlayerCommands, 'face' | 'select'>;
  readonly lift: Pick<LiftView, 'ascending' | 'departing'>;
  readonly locked: boolean;
  readonly events: Pick<EventsCommands, 'clearEffect' | 'clearMessage' | 'note' | 'play' | 'record' | 'showEffect'>;
  readonly equipment: Pick<EquipmentView, 'magnetic'> & Pick<EquipmentCommands, 'activate' | 'coolMagnet'>;
  readonly time: number;
};

export class ItemUse extends SessionSystem<Dependencies> {
  use(id: Item, command: UseRules, magnet = false, dir = 0) {
    const { targets, player, lift, locked, events, equipment, time } = this.context;
    if (!targets.canInteract(id) || lift.ascending || locked || player.route.length ||
        (player.hidden && !command.exitsLocker) || command.ready?.() === false || command.check?.('use') === false)
      return false;

    const p = targets.at(id);
    if (magnet && command.canPull?.(p) === false) return false;
    if (magnet ? !equipment.activate('magnet') || !equipment.magnetic(id) : !targets.near(id)) {
      if (magnet) events.note('Магнит не достаёт или мешает стена');
      else events.note('Подойди ближе', 'feedback', 'Слишком далеко');
      return false;
    }
    events.clearMessage();
    const result = command.execute(p, magnet, dir);
    if (!result) return false;
    if (result === 'transition') return true;

    const detail = typeof result === 'object' ? result : undefined;
    if (magnet) equipment.coolMagnet(time);
    if (lift.departing) events.clearEffect();
    else {
      if (!command.ownEffect) events.showEffect({
        item: id, p: player.pos, q: p, t: time,
        kind: detail?.scan ? 'scan' : magnet ? 'magnet' : 'use',
      });
      player.face(angle(player.pos, p));
    }
    events.play(typeof result === 'string' ? result : result.sound);
    player.select();
    events.record(detail?.record ?? (magnet ? 'Магнит · ' : '') + names[id]);
    return true;
  }
}
