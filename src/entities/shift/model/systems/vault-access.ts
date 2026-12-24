import type { GuardView } from '../guard';
import type { EventsCommands, PatrolView, SecurityCommands, SecurityView, StationView } from '../ports';
import { crossing } from '../rooms';
import { threshold } from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly bay: Pick<StationView, 'cabinet'>;
  readonly patrolGuard: Pick<GuardView, 'inside' | 'pos'>;
  readonly patrol: Pick<PatrolView, 'next'>;
  readonly time: number;
  readonly events: Pick<EventsCommands, 'noise' | 'note' | 'record' | 'respond' | 'signal'>;
  readonly security: Pick<SecurityView, 'alarm' | 'circuit'> & Pick<SecurityCommands, 'endDiagnostic'>;
};

export class VaultAccess extends SessionSystem<Dependencies> {
  doorVisit?: 'scan' | 'inspected';
  hasCard = false;
  get guardHasCard() {
    const g = this.context;
    return !this.hasCard || g.bay.cabinet.empty;
  }
  get canOperateVault() {
    return this.hasCard && !this.doorLocked;
  }
  get canScanCard() {
    return this.canOperateVault && !this.open;
  }
  get vaultOccupied() {
    const g = this.context;
    return (!g.patrolGuard.inside && Math.abs(g.patrolGuard.pos.y - 2.5) < .48 && Math.abs(g.patrolGuard.pos.x - 2) < .55) ||
      !!(g.patrol.next && crossing(g.patrolGuard.pos, g.patrol.next, 'y', 2.5) === 2);
  }
  doorLocked = false;
  private doorChanged = -1;
  private readonly shutterDelay = .08;
  private readonly shutterDuration = .42;
  get shutterTravel() {
    const g = this.context;
    const t = Math.max(0, Math.min(1, (g.time - this.doorChanged - this.shutterDelay) / this.shutterDuration));
    return this.open ? t : 1 - t;
  }
  open = false;
  setVaultDoor(open: boolean) {
    const g = this.context;
    const travel = this.shutterTravel;
    const start = open ? travel : 1 - travel;
    this.doorChanged = start ? g.time - this.shutterDelay - start * this.shutterDuration : g.time;
    this.open = open;
    this.doorVisit = undefined;
  }
  operateVault(scan: boolean, magnet: boolean) {
    const g = this.context;
    if (this.vaultOccupied) {
      g.events.respond('09', 'blocked', 'Проход занят', 'В проёме охранник');
      return false;
    }
    if (scan) {
      g.security.endDiagnostic();
      g.events.record('Пропуск №09');
      if (!g.security.alarm) g.events.note(g.security.circuit === 'off' ? 'Дверь открыта' : 'Лазеры погашены до закрытия двери', 'scene');
    }
    g.events.signal('09', 'accepted', scan ? '№09 принят' : 'Закрыто');
    this.setVaultDoor(scan);
    if (!scan) g.events.noise(threshold, magnet ? 1.5 : 2.4);
    return true;
  }

  collectCard() { this.hasCard = true; }
  lockDoor() { this.doorLocked = true; }
  beginScan() { this.doorVisit = 'scan'; }
  finishInspection() { this.doorVisit = 'inspected'; }
  endVisit() { this.doorVisit = undefined; }

  restoreForForecast(source: this) {
    this.doorVisit = source.doorVisit;
    this.hasCard = source.hasCard;
    this.doorLocked = source.doorLocked;
    this.doorChanged = source.doorChanged;
    this.open = source.open;
  }
}
