import type { GuardView } from '../guard';
import type {
  EventsCommands, PatrolView, PlayerView, SecurityCommands, SecurityView, VaultCommands, VaultView,
  ZoneView,
} from '../ports';
import { dist, same, fixed, vault, threshold, inside } from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly patrolGuard: Pick<GuardView, 'inside' | 'pos' | 'pursuit' | 'stop' | 'wait'>;
  readonly patrol: Pick<PatrolView, 'mode'>;
  readonly security: Pick<SecurityView, 'caseProtected'> & Pick<SecurityCommands, 'raiseAlarm'>;
  readonly vault: Pick<VaultView, 'doorLocked' | 'doorVisit' | 'guardHasCard' | 'open'> &
    Pick<VaultCommands, 'beginScan' | 'endVisit' | 'finishInspection' | 'setVaultDoor'>;
  readonly events: Pick<EventsCommands, 'play'>;
  readonly zone: Pick<ZoneView, 'warehouse'>;
  readonly player: Pick<PlayerView, 'pos'>;
};

export class VaultReader extends SessionSystem<Dependencies> {
  get atReader() {
    const g = this.context;
    return !g.patrolGuard.inside && !g.patrolGuard.pursuit && g.patrol.mode === 'patrol' &&
      g.patrolGuard.stop.activity === 'reader' && g.patrolGuard.wait > 0 && same(g.patrolGuard.pos, threshold);
  }
  // The guard briefly has the pass in hand while checking the door.
  get cardCheck() {
    const g = this.context;
    if (
      !g.vault.guardHasCard ||
      !g.security.caseProtected ||
      g.vault.doorLocked ||
      g.vault.doorVisit === 'inspected' ||
      (g.vault.open && g.vault.doorVisit !== 'scan') ||
      !this.atReader
    )
      return 0;
    const elapsed = g.patrolGuard.stop.wait - g.patrolGuard.wait;
    return Math.max(0, Math.min(1, elapsed / 0.62, (1.45 - elapsed) / 0.4));
  }
  guardDoor(open: boolean) {
    const g = this.context;
    if (open && g.vault.doorLocked) return;
    if (!g.vault.guardHasCard) {
      if (open && !g.patrolGuard.inside && (same(g.patrolGuard.pos, threshold) || same(g.patrolGuard.pos, inside)))
        g.security.raiseAlarm('pass');
      return;
    }
    g.vault.setVaultDoor(open);
    g.events.play('power');
  }
  updateReader() {
    const g = this.context;
    // A completed check lasts until the guard leaves. Stealing the pass
    // while he puts it away is only discovered on his next visit.
    if (g.vault.doorVisit === 'inspected') {
      const left = g.vault.open ? !vault(g.patrolGuard.pos) && dist(g.patrolGuard.pos, fixed.door) >= 3.3 : !same(g.patrolGuard.pos, threshold);
      if (!left) return;
      g.vault.endVisit();
    }
    if (this.atReader && !g.vault.open && !g.vault.doorLocked && !g.vault.guardHasCard) {
      g.security.raiseAlarm('pass');
    } else if (!g.vault.open && this.cardCheck === 1) {
      this.guardDoor(true);
      g.vault.beginScan();
    } else if (g.vault.doorVisit === 'scan' && !this.cardCheck) {
      if (g.zone.warehouse && g.player.pos.x === 2 && g.player.pos.y > 2 && g.player.pos.y < 3) return;
      this.guardDoor(false);
      g.vault.finishInspection();
    }
  }
}
