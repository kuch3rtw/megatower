import type { GuardView } from '../guard';
import type {
  EquipmentCommands, EquipmentView, EventsCommands, HatchView, PlayerCommands, PlayerView,
  SecurityCommands, SecurityView, StationCommands, StationView, VisionView,
} from '../ports';
import { Point, pace, dist, angle, fixed, RelayAction, pi, duct } from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly vision: Pick<VisionView, 'line' | 'visibleTo'>;
  readonly bay: Pick<StationView, 'machineDelay'> & Pick<StationCommands, 'purge'>;
  readonly equipment: Pick<EquipmentView, 'boltsLeft'> & Pick<EquipmentCommands, 'collectBolt'>;
  readonly events: Pick<EventsCommands, 'note' | 'play' | 'record' | 'showEffect'>;
  readonly guards: readonly GuardView[];
  readonly hatch: Pick<HatchView, 'guardingHatch'>;
  readonly player: Pick<PlayerView, 'pos'> & Pick<PlayerCommands, 'face'>;
  readonly security: Pick<SecurityView, 'circuit'> & Pick<SecurityCommands, 'disableCircuit'>;
  readonly time: number;
};

export class VentDevices extends SessionSystem<Dependencies> {
  toolsEmpty = false;
  monitorOn = false;
  steamPrimed = false;
  get hatchThreats() {
    const g = this.context;
    const watched = (bay: boolean, p: Point) => g.guards.some(npc =>
      npc.inside === bay && (dist(npc.pos, p) < 1.3 || npc.sees(g, p)));
    return { exit: g.hatch.guardingHatch || watched(false, fixed.service), duct: watched(true, duct.bay) };
  }
  wireCutAt = Infinity;
  get cutting() {
    const g = this.context;
    return this.wireCutAt !== Infinity && g.time < this.wireCutAt;
  }
  operate(order: Exclude<RelayAction, 'duct' | 'exit'>) {
    const g = this.context;
    if (order === 'wires' && g.security.circuit !== 'armed') return;
    g.player.face(order === 'wires' ? angle(g.player.pos, duct.panel) : -pi / 2);
    g.events.showEffect({ kind: 'use', item: 'service', p: g.player.pos, q: g.player.pos, t: g.time });
    switch (order) {
      case 'tools':
        if (this.toolsEmpty) return g.events.note('Ящик пуст');
        this.toolsEmpty = true;
        g.equipment.collectBolt();
        g.events.play('coin');
        g.events.record('Запасная гайка');
        g.events.note('Найдена гайка · С собой ' + g.equipment.boltsLeft);
        break;
      case 'monitor':
        this.monitorOn = true;
        g.events.play('terminal');
        g.events.record('Монитор люков B1');
        g.events.note('Красный огонь у лестницы — рядом охрана');
        break;
      case 'valve':
        if (g.bay.machineDelay('purge')) return g.events.note('Подача пара восстанавливается');
        this.steamPrimed = !this.steamPrimed;
        g.events.play('vent');
        g.events.record('Вентиль продувки');
        g.events.note(this.steamPrimed ? 'Пар пойдёт при выходе в приёмку' : 'Подача пара отменена');
        break;
      case 'wires':
        this.wireCutAt = g.time + .55 * pace;
        break;
      default: order satisfies never;
    }
  }

  finishCut() {
    const g = this.context;
    if (g.time < this.wireCutAt || g.security.circuit !== 'armed') return;
    g.security.disableCircuit();
    g.events.record('Перерезано питание К-17');
    g.events.play('power');
    g.events.note('Лазеры К-17 отключены');
  }
  releaseSteam() {
    if (!this.steamPrimed) return;
    this.steamPrimed = false;
    this.context.bay.purge();
  }

  restoreForForecast(source: this) {
    this.toolsEmpty = source.toolsEmpty;
    this.monitorOn = source.monitorOn;
    this.steamPrimed = source.steamPrimed;
    this.wireCutAt = source.wireCutAt;
  }
}
