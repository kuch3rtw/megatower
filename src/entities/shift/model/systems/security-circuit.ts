import type { GuardView } from '../guard';
import type {
  CargoView, EventsCommands, EventsView, PatrolCommands, PatrolView, PlayerView, ReceivingDoorView,
  TargetsView, VaultView, ZoneView,
} from '../ports';
import { pace, seconds, round, fixed, sensorRadius, diagnosticDuration } from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly zone: Pick<ZoneView, 'warehouse'>;
  readonly targets: Pick<TargetsView, 'near'>;
  readonly cargo: Pick<CargoView, 'parcel'>;
  readonly delivery: boolean;
  readonly door10: Pick<ReceivingDoorView, 'hallTarget'>;
  readonly vault: Pick<VaultView, 'doorLocked' | 'doorVisit' | 'hasCard' | 'open' | 'shutterTravel'>;
  readonly events: Pick<EventsView, 'effect'> &
    Pick<EventsCommands, 'clearMessage' | 'note' | 'play' | 'record' | 'respond'>;
  lose(reason: string): void;
  readonly patrol: Pick<PatrolView, 'mode'> & Pick<PatrolCommands, 'assign'>;
  readonly patrolGuard: Pick<GuardView, 'pursuit'>;
  readonly player: Pick<PlayerView, 'pos' | 'route'>;
  readonly time: number;
};

export class SecurityCircuit extends SessionSystem<Dependencies> {
  circuit: 'armed' | 'off' | 'alarm' = 'armed';
  // An authorized opening bypasses the beams only for the life of the opening.
  // The relay and a latched alarm survive a complete open/close cycle.
  get state() {
    const g = this.context;
    return this.circuit === 'armed' && (g.vault.open || g.vault.shutterTravel > 0) ? 'off' : this.circuit;
  }
  private alarmAt = 0;
  private alarmSource?: 'sensors' | 'pass';
  get passAlarm() {
    return this.alarmSource === 'pass';
  }
  get reportingMissingPass() {
    const g = this.context;
    return this.passAlarm && g.time - this.alarmAt < 2 * pace;
  }
  get title() {
    return this.passAlarm ? 'Пропал пропуск №09' : 'Тревога К-17';
  }
  get alarm() {
    return this.state === 'alarm';
  }
  get lockdownLeft() {
    const g = this.context;
    return Math.max(0, 8 * pace - (g.time - this.alarmAt));
  }
  // A diagnostic suspends only the beams. The pass and the relay still work.
  get caseProtected() {
    const g = this.context;
    return this.circuit === 'armed' && g.cargo.parcel.kind === 'home';
  }
  diagnosticLeft = 0;
  get diagnosticSeconds() {
    return Math.max(0, Math.ceil(seconds(this.diagnosticLeft) - 1e-8));
  }
  get canDiagnose() {
    const g = this.context;
    // A routine badge check must not eat a terminal command en route.
    return this.circuit === 'armed' && (!g.vault.open || g.vault.doorVisit === 'scan');
  }
  get sensorsArmed() {
    const g = this.context;
    return !g.delivery && this.state === 'armed' && !this.diagnosticLeft;
  }
  get readingDispatch() {
    const g = this.context;
    return g.events.effect?.item === 'computer' && !g.player.route.length && g.targets.near('computer');
  }
  get dispatchReport() {
    const g = this.context;
    if (this.alarm) return 'Тревога · Лифт заблокирован';
    if (g.delivery) return 'Приёмка · Дверь 10';
    if (g.cargo.parcel.kind !== 'home') return 'Ячейка пуста';
    if (this.diagnosticLeft)
      return g.vault.doorLocked ? 'Лазеры отключены · Дверь заблокирована' : 'Забери кейс до включения лазеров';
    if (g.vault.open && this.circuit === 'armed') return 'Датчики отключены до закрытия №09';
    if (!this.sensorsArmed) return 'Датчики отключены';
    if (g.vault.doorLocked) return 'Датчики активны · Дверь 09 заблокирована';
    return g.vault.hasCard
      ? 'Датчики активны · Карта подходит к двери 09'
      : 'Датчики активны · Отключение по карте у двери 09';
  }
  checkSensors() {
    const g = this.context;
    if (
      !g.zone.warehouse ||
      !this.sensorsArmed ||
      Math.max(Math.abs(g.player.pos.x - fixed.case.x), Math.abs(g.player.pos.y - fixed.case.y)) > sensorRadius
    )
      return;
    this.raiseAlarm('sensors');
  }
  raiseAlarm(source: 'sensors' | 'pass') {
    const g = this.context;
    if (this.alarm) return;
    this.alarmSource = source;
    this.circuit = 'alarm';
    this.alarmAt = g.time;
    this.diagnosticLeft = 0;
    g.events.record(this.title);
    g.events.play('siren');
    if (!g.patrolGuard.pursuit && g.patrol.mode !== 'aim') g.patrol.assign('respond', round(g.door10.hallTarget));
    g.events.clearMessage();
  }
  entryHintUntil = 0;
  explainEntry() {
    const g = this.context;
    g.events.respond('09', 'denied', g.vault.doorLocked ? '№09 заблокирована' : !g.vault.hasCard ? 'Нужен №09' : 'Закрыто',
      g.vault.doorLocked ? 'Дверь 09 заблокирована. Путь через перила' :
      !g.vault.hasCard ? 'Нужен пропуск №09. Без него — через перила' : 'Проход закрыт. Приложи карту №09',
    );
    this.entryHintUntil = g.time + 5;
  }
  missingReported = false;
  dispatchAlert = false;
  step(before: number, dt: number) {
    const g = this.context;
    if (this.diagnosticLeft) {
      const previous = this.diagnosticSeconds;
      this.diagnosticLeft = Math.max(0, this.diagnosticLeft - dt);
      if (this.diagnosticLeft < 1e-8) {
        this.diagnosticLeft = 0;
        if (g.cargo.parcel.kind === 'home') {
          g.events.play('terminal');
          if (this.sensorsArmed) g.events.note('Лазеры К-17 снова активны');
        } else if (g.cargo.parcel.kind !== 'guard' && !this.missingReported) {
          this.dispatchAlert = true;
          g.events.play('radio');
          g.events.note('Пропажа К-17 · Сигнал отправлен охране');
        }
      } else if (previous <= 4 && this.diagnosticSeconds < previous) g.events.play('countdown');
    }
    if (
      this.alarm &&
      Math.floor((g.time - this.alarmAt) / pace) > Math.floor((before - this.alarmAt) / pace)
    )
      g.events.play('siren');
  }
  resolveAlarm() {
    const g = this.context;
    this.checkSensors();
    if (this.alarm && this.lockdownLeft <= 0) {
      g.lose('Сработала полная блокировка склада');
      return;
    }
  }

  diagnose() {
    const g = this.context;
    if (this.diagnosticLeft) return false;
    if (this.canDiagnose) {
      this.diagnosticLeft = diagnosticDuration;
      g.events.note('Лазеры отключены на 8 с', 'terminal');
    }
    return true;
  }

  clearEntryHint() { this.entryHintUntil = 0; }
  reportMissing() { this.missingReported = true; }
  clearCargoAlert() {
    this.missingReported = false;
    this.dispatchAlert = false;
  }

  endDiagnostic() { this.diagnosticLeft = 0; }
  disableCircuit() {
    this.circuit = 'off';
    this.endDiagnostic();
  }

  restoreForForecast(source: this) {
    this.circuit = source.circuit;
    this.alarmAt = source.alarmAt;
    this.alarmSource = source.alarmSource;
    this.diagnosticLeft = source.diagnosticLeft;
    this.entryHintUntil = source.entryHintUntil;
    this.missingReported = source.missingReported;
    this.dispatchAlert = source.dispatchAlert;
  }
}
