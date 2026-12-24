import type { GuardView } from '../guard';
import type {
  EventsCommands, PassagesView, PatrolCommands, PatrolView, PlayerView, ReaderCommands,
  VaultCommands, VaultView, VentilationView, WarehousePropsView, ZoneView,
} from '../ports';
import { pt, pace, dist, same, fixed, relay, sweepDuration, beamRadius, barrelStop, pi } from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly events: Pick<EventsCommands, 'note' | 'play' | 'record'>;
  readonly passages: Pick<PassagesView, 'transit'>;
  readonly patrol: Pick<PatrolView, 'mode' | 'target'> & Pick<PatrolCommands, 'assign'>;
  readonly patrolGuard: Pick<GuardView, 'pos' | 'suspicion' | 'visible' | 'wait'>;
  readonly player: Pick<PlayerView, 'pos'>;
  readonly props: Pick<WarehousePropsView, 'barrel'>;
  readonly reader: Pick<ReaderCommands, 'guardDoor'>;
  readonly vault: Pick<VaultView, 'doorLocked' | 'guardHasCard' | 'open'> & Pick<VaultCommands, 'lockDoor'>;
  readonly ventilation: Pick<VentilationView, 'changingFloor' | 'descent' | 'inside'>;
  readonly zone: Pick<ZoneView, 'warehouse'>;
};

export class HatchSearch extends SessionSystem<Dependencies> {
  private hatchInspection = 0;
  private aimingBelow = false;
  get hatchOpen() {
    const g = this.context;
    return g.props.barrel === barrelStop && g.passages.transit?.id !== 'duct' && g.ventilation.descent >= 1 / 3;
  }
  get checkingHatch() {
    const g = this.context;
    return (
      g.patrol.mode === 'search' &&
      same(g.patrol.target, fixed.service) &&
      dist(g.patrolGuard.pos, fixed.service) <= 1 &&
      this.hatchOpen
    );
  }
  // The beam reaches one cell down the duct before returning to the ladder.
  get flashlight() {
    const g = this.context;
    if (this.aimingBelow && !g.zone.warehouse) return g.patrol.target;
    if (g.patrol.mode !== 'sweep') return;
    const t = 1 - g.patrolGuard.wait / sweepDuration;
    const travel = Math.min(1, 1 - Math.cos(2 * pi * t));
    return pt(relay.exit.x, relay.exit.y - travel);
  }
  get inBeam() {
    const g = this.context;
    const light = this.flashlight;
    return !!light && this.hatchOpen && (g.ventilation.changingFloor || (g.ventilation.inside && dist(light, g.player.pos) <= beamRadius));
  }
  get guardingHatch() {
    return this.checkingHatch || this.searchingBelow;
  }
  get searchingBelow() {
    const g = this.context;
    return g.patrol.mode === 'sweep' || (this.aimingBelow && !g.zone.warehouse);
  }
  get approachingHatch() {
    const g = this.context;
    return g.patrol.mode === 'investigate' && same(g.patrol.target, fixed.service);
  }
  reset(aimingBelow: boolean) {
    this.hatchInspection = 0;
    this.aimingBelow = aimingBelow;
  }
  holdSweep(dt: number) {
    const g = this.context;
    // A noise only attracts the patrol. A report requires time at the open hatch.
    this.hatchInspection = this.checkingHatch ? this.hatchInspection + dt : 0;
    if (this.hatchInspection >= 1.65 * pace) {
      if (g.vault.guardHasCard && !g.vault.doorLocked) {
        g.vault.lockDoor();
        if (g.vault.open) g.reader.guardDoor(false);
        g.events.play('radio');
        g.events.record('Блокировка 09');
        g.events.note('Дверь 09 заблокирована. Охранник проверяет лаз');
      }
      g.patrol.assign('sweep', fixed.service, sweepDuration);
    }
    // Hold the light on the first sign of movement. Ren can slip out of the spot.
    return g.patrol.mode === 'sweep' && g.patrolGuard.visible && !g.ventilation.changingFloor && g.patrolGuard.suspicion >= 0.24;
  }

  restoreForForecast(source: this) {
    this.hatchInspection = source.hatchInspection;
    this.aimingBelow = source.aimingBelow;
  }
}
