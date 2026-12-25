import type { PlayerView, TargetsView, CargoView, ChaseView, EquipmentCommands, EventsCommands, PatrolView, SecurityView } from '../ports';
import { pace, rideDuration, liftDrop, pt, Sound } from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly capture: boolean;
  readonly locked: boolean;
  readonly player: Pick<PlayerView,'route'|'hidden'|'queued'>;
  readonly targets: Pick<TargetsView,'near'>;
  readonly cargo: Pick<CargoView, 'carried'>;
  readonly chase: Pick<ChaseView, 'local'>;
  readonly equipment: Pick<EquipmentCommands, 'disableOptic'>;
  readonly events: Pick<EventsCommands, 'clearMessage' | 'noise' | 'note' | 'play'>;
  win(): void;
  readonly patrol: Pick<PatrolView, 'mode'>;
  readonly patrolGuard: { readonly suspicion: number; loseSight(): void };
  readonly security: Pick<SecurityView, 'alarm' | 'title'>;
  readonly started: boolean;
  start(): void;
  readonly time: number;
  readonly watch?: { readonly visible: boolean };
};

export class Lift extends SessionSystem<Dependencies> {
  private ride = 1;
  // The trip is outside mission time. Keep Ren and the cargo on the deck
  // until the lower stop, where the hub can take over the platform.
  departing = false;
  private settling = 0;
  returned = false;
  get canReturn() {
    const g=this.context;
    return g.started && !g.locked && !this.moving && !g.cargo.carried && !g.player.hidden &&
      !g.player.route.length && !g.player.queued && g.targets.near('lift');
  }

  returnEmpty() {
    if (!this.canReturn || !this.depart()) return false;
    this.context.events.play('power');
    return true;
  }
  get moving() {
    return this.ascending || (this.departing && this.ride > 0);
  }
  get animationTime() {
    const g = this.context;
    return g.time + (this.departing ? 1 : -1) * this.rideRemaining;
  }
  get rideTime() {
    return this.arrival * rideDuration;
  }
  get rideRemaining() {
    return rideDuration - this.rideTime;
  }
  board() {
    const g = this.context;
    g.start();
    this.ride = 0;
  }
  get arrival() {
    const g = this.context;
    return g.started ? this.ride : 0;
  }
  get ascending() {
    const g = this.context;
    return g.started && !this.departing && this.ride < 1;
  }
  get platformHeight() {
    if (this.arrival === 1) return 0;
    const t = Math.min(1, this.arrival / 0.91);
    const settle = Math.max(0, (this.arrival - 0.91) / 0.09);
    return -liftDrop * (1 - t * t * (3 - 2 * t)) + 0.036 * Math.sin(Math.PI * settle);
  }
  step(dt: number) {
    const g = this.context;
    if (this.departing) {
      if (this.ride > 0) {
        this.ride = Math.max(0, this.ride - dt / rideDuration);
        if (this.ride === 0) g.events.play('impact');
      } else if ((this.settling += dt) >= 0.2 * pace) {
        if (g.cargo.carried) g.win();
        else this.returned=true;
      }
      return;
    }
    if (this.ascending) {
      this.ride = Math.min(1, this.ride + dt / rideDuration);
      if (this.ride === 1) g.events.play('impact');
      return;
    }
  }

  private depart() {
    const g=this.context;
    if (g.patrol.mode === 'aim' || g.patrolGuard.suspicion > 0 || (g.capture && (g.watch?.visible || g.chase.local))) {
      g.events.note('Сначала уйди из поля зрения', 'feedback', 'Рэн на виду');
      return false;
    }
    if (g.security.alarm) {
      g.events.note(g.security.title + '. Лифт заблокирован');
      return false;
    }
    this.departing = true;
    g.equipment.disableOptic();
    g.events.clearMessage();
    g.patrolGuard.loseSight();
    return true;
  }

  use(): Sound | false {
    const g=this.context;
    if (g.cargo.carried) return this.depart() ? 'power' : false;
    const heard = g.events.noise(pt(6, 6), 10);
    g.events.note(heard ? 'Охранник идёт проверять лифт' : 'Звонок остался без ответа');
    return 'radio';
  }

  restoreForForecast(source: this) {
    this.returned = source.returned;
    this.ride = source.ride;
    this.departing = source.departing;
    this.settling = source.settling;
  }
}
