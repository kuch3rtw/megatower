import type { GuardHandle } from '../guard';
import type {
  AimFlash, EquipmentCommands, EquipmentView, EventsCommands, HatchView, PatrolCommands, PlayerView,
  SecurityView, VentilationView, VisionCommands,
} from '../ports';
import { round } from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly hatch: Pick<HatchView, 'searchingBelow'>;
  readonly vision: Pick<VisionCommands, 'recordSighting'>;
  readonly security: Pick<SecurityView, 'alarm'>;
  readonly events: Pick<EventsCommands, 'clearMessage' | 'note' | 'play'>;
  readonly patrol: Pick<PatrolCommands, 'assign' | 'track'>;
  readonly ventilation: Pick<VentilationView, 'inside'>;
  readonly player: Pick<PlayerView, 'pos'>;
  readonly equipment: Pick<EquipmentView, 'armor' | 'shieldUntil'> & Pick<EquipmentCommands, 'breakArmor'>;
  readonly time: number;
  readonly patrolGuard: Pick<GuardHandle, 'identify' | 'pos'>;
  lose(reason: string): void;
};

export class GuardAim extends SessionSystem<Dependencies> {
  fired?: AimFlash;
  shot = 0;
  aimDuration = 0;
  acquire(distance: number) {
    const g = this.context;
    g.vision.recordSighting();
    if (!g.security.alarm) g.events.play('alarm');
    g.patrol.assign('aim', g.ventilation.inside ? g.player.pos : round(g.player.pos));
    this.aimDuration = !g.ventilation.inside && distance <= 1.3 ? 0.42 : 0.72;
    this.shot = Math.max(this.aimDuration, g.equipment.shieldUntil - g.time);
    g.patrolGuard.identify();
    g.events.clearMessage();
  }
  advance(dt: number, contact: boolean) {
    const g = this.context;
    if (!g.hatch.searchingBelow) g.patrol.track(round(g.player.pos));
    this.shot = Math.max(0, this.shot - dt);
    if (g.time < g.equipment.shieldUntil || (this.shot > 0 && !contact)) return;
    if (!contact) {
      this.fired = { t: g.time, from: g.patrolGuard.pos, to: g.player.pos };
      g.events.play('shot');
    }
    if (g.equipment.armor) {
      this.aimDuration = this.shot = 1.3;
      g.equipment.breakArmor(g.time + this.shot);
      g.events.note('Броня разбита! Уходи за укрытие', 'feedback', 'Броня разбита!');
    } else {
      g.lose(g.hatch.searchingBelow
        ? 'Охранник заметил Рэна в свете фонаря'
        : contact
        ? 'Охранник перехватил тебя вплотную'
        : 'Не успел выйти из сектора огня');
      g.events.clearMessage();
    }
  }

  cancelShot() { this.shot = 0; }

  restoreForForecast(source: this) {
    this.shot = source.shot;
    this.aimDuration = source.aimDuration;
    this.fired = source.fired && { ...source.fired };
  }
}
