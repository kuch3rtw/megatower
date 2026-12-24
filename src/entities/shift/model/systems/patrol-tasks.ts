import type { GuardHandle } from '../guard';
import type {
  CargoCommands, CargoView, EventsCommands, PatrolCommands, PatrolView, PlayerView, ReaderCommands,
  ReaderView, ReceivingDoorView, SecurityCommands, SecurityView, VaultCommands, VaultView,
  VisionView, WarehousePropsCommands, WarehousePropsView, ZoneView,
} from '../ports';
import { pt, pace, dist, round, same, fixed, receivingDoor, vault, threshold, liftPost, pedestal, inspectionPoint } from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly cargo: Pick<CargoView, 'inReceiving' | 'parcel'> & Pick<CargoCommands, 'recover' | 'restore'>;
  readonly delivery: boolean;
  readonly door10: Pick<ReceivingDoorView, 'hallTarget'>;
  readonly events: Pick<EventsCommands, 'note' | 'play'>;
  readonly patrol: Pick<PatrolView, 'mode' | 'target'> & Pick<PatrolCommands, 'assign' | 'resume'>;
  readonly patrolGuard: Pick<GuardHandle, 'nextStop' | 'pauseFor' | 'pos' | 'stop' | 'wait'>;
  readonly player: Pick<PlayerView, 'pos'>;
  readonly props: Pick<WarehousePropsView, 'power'> & Pick<WarehousePropsCommands, 'restorePower'>;
  readonly reader: Pick<ReaderView, 'atReader'> & Pick<ReaderCommands, 'guardDoor'>;
  readonly security: Pick<SecurityView, 'alarm' | 'diagnosticLeft' | 'dispatchAlert' | 'missingReported'> &
    Pick<SecurityCommands, 'reportMissing'>;
  readonly vault: Pick<VaultView, 'doorVisit' | 'guardHasCard' | 'open'> & Pick<VaultCommands, 'finishInspection'>;
  readonly vision: Pick<VisionView, 'sees'>;
  readonly zone: Pick<ZoneView, 'warehouse'>;
};

export class PatrolTasks extends SessionSystem<Dependencies> {
  private finishInspection() {
    const g = this.context;
    // Inspect an open vault once. Only returning recovered cargo calls for
    // a separate sealing action, and that requires the original badge.
    g.vault.finishInspection();
    g.patrol.resume();
  }
  private inspectRoom() {
    const g = this.context;
    if (g.patrol.mode === 'report' || g.patrol.mode === 'repair' || g.patrol.mode === 'returnCase') return;
    if (g.patrol.mode === 'recover') {
      if (g.cargo.parcel.kind !== 'floor' || g.cargo.inReceiving || !same(g.cargo.parcel.p, g.patrol.target))
        g.patrol.assign('search', g.patrolGuard.pos, 1.3);
      return;
    }
    if (g.cargo.parcel.kind === 'floor' && !g.cargo.inReceiving &&
        !(g.delivery && same(g.cargo.parcel.p, receivingDoor.hall)) &&
        g.vision.sees(g.cargo.parcel.p, false, false)) {
      g.patrol.assign('recover', g.cargo.parcel.p);
      return;
    }
    if (g.patrol.mode === 'seal' && !g.vault.guardHasCard) {
      this.finishInspection();
      return;
    }
    if ((g.patrol.mode === 'checkDoor' || g.patrol.mode === 'seal') && !g.vault.open) {
      g.patrol.resume();
      return;
    }
    if (
      (g.patrol.mode === 'patrol' ||
        g.patrol.mode === 'search' ||
        (g.patrol.mode === 'investigate' && same(g.patrol.target, threshold))) &&
      g.vault.open && !g.vault.doorVisit &&
      !vault(g.patrolGuard.pos) &&
      dist(g.patrolGuard.pos, fixed.door) < 3.3 &&
      (g.reader.atReader || g.vision.sees(fixed.door, false, false))
    ) {
      g.patrol.assign('checkDoor', inspectionPoint);
    }
  }
  updateAssignment() {
    const g = this.context;
    if (g.security.alarm) g.patrol.assign('respond', round(g.door10.hallTarget));
    else this.inspectRoom();
    // A sighting or a case already being recovered takes priority over
    // the radio. Once dispatched, a distraction can break the intercept.
    if (
      g.security.dispatchAlert &&
      !g.security.missingReported &&
      g.patrol.mode !== 'report' &&
      g.patrol.mode !== 'recover' &&
      g.patrol.mode !== 'returnCase' &&
      !g.security.alarm
    ) {
      g.security.reportMissing();
      g.patrol.assign('intercept', liftPost, 0.65 * pace);
    } else if (
      g.patrol.mode === 'patrol' &&
      g.patrolGuard.stop.name === 'cargo' &&
      g.patrolGuard.wait > 2 &&
      g.patrolGuard.wait < 2.5 &&
      g.props.power &&
      !g.security.diagnosticLeft &&
      !g.delivery && g.cargo.parcel.kind !== 'home' &&
      !g.security.missingReported
    ) {
      g.security.reportMissing();
      g.patrol.assign('intercept', liftPost, 3.7);
      g.events.play('radio');
      g.events.note('Охранник заметил пропажу и проверит лифт');
    }
  }
  finishTask() {
    const g = this.context;
    if (g.patrol.mode === 'patrol') {
      g.patrolGuard.nextStop();
      g.patrol.resume();
    } else if (g.patrol.mode === 'checkDoor') this.finishInspection();
    else if (g.patrol.mode === 'seal') {
      if (g.zone.warehouse && g.player.pos.x === 2 && g.player.pos.y > 2 && g.player.pos.y < 3) g.patrolGuard.pauseFor(0.15);
      else {
        g.reader.guardDoor(false);
        g.vault.finishInspection();
        g.patrol.resume();
      }
    } else if (g.patrol.mode === 'recover') {
      g.cargo.recover();
      g.patrol.assign('returnCase', g.delivery ? receivingDoor.hall : pedestal);
    } else if (g.patrol.mode === 'returnCase') {
      g.cargo.restore(g.delivery);
      if (g.delivery) {
        g.patrol.resume();
        return;
      }
      if (g.vault.guardHasCard) g.patrol.assign('seal', threshold);
      else this.finishInspection();
    } else if (
      g.patrol.mode === 'report' ||
      g.patrol.mode === 'watchLift' ||
      g.patrol.mode === 'search' ||
      g.patrol.mode === 'checkExit' ||
      g.patrol.mode === 'sweep' ||
      g.patrol.mode === 'inspect'
    )
      g.patrol.resume();
    else if (g.patrol.mode === 'repair' && same(g.patrolGuard.pos, pt(7, 1))) {
      g.props.restorePower();
      g.events.play('power');
      g.patrol.resume();
      g.events.note('Охранник вернул свет');
    }
  }
}
