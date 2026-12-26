import type { GuardView } from '../guard';
import type {
  EventsCommands, LiftView, PassagesView, PlayerCommands, PlayerView, ReceivingDoorView,
  SecurityCommands, SecurityView, VaultView, ZoneView,
} from '../ports';
import { type Outcome, Point, fixed, receivingDoor, same, CaseState, vault, caseImpact } from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly zone: Pick<ZoneView, 'warehouse'>;
  readonly patrolGuard: Pick<GuardView, 'pos'>;
  readonly door10: Pick<ReceivingDoorView, 'crossingRequested' | 'inside' | 'progress'>;
  readonly vault: Pick<VaultView, 'open' | 'canScanCard'>;
  readonly events: Pick<EventsCommands, 'noise' | 'note' | 'play' | 'record' | 'showEffect'>;
  readonly lift: Pick<LiftView, 'departing'>;
  readonly outcome: Outcome;
  readonly passages: Pick<PassagesView, 'exit'>;
  readonly player: Pick<PlayerView, 'hidden' | 'pos' | 'queued' | 'route'> &
    Pick<PlayerCommands, 'cancelItem' | 'select'>;
  readonly security: Pick<SecurityView, 'alarm' | 'diagnosticLeft'> &
    Pick<SecurityCommands, 'checkSensors' | 'clearCargoAlert'>;
  readonly time: number;
};

export class Cargo extends SessionSystem<Dependencies> {
  parcel: CaseState = { kind: 'home' };
  get position(): Point {
    const state = this.parcel;
    switch (state.kind) {
      case 'home': return fixed.case;
      case 'floor': return state.p;
      case 'flight': return state.to;
      case 'guard': return this.context.patrolGuard.pos;
      case 'ren': return this.context.player.pos;
    }
  }
  get carried() {
    return this.parcel.kind === 'ren';
  }
  get canPickUp() {
    const g = this.context;
    return (this.parcel.kind === 'home' && !g.door10.inside) ||
      (this.parcel.kind === 'floor' && g.door10.inside === this.inReceiving);
  }
  get inReceiving() {
    return (this.parcel.kind === 'floor' || this.parcel.kind === 'flight') && !!this.parcel.receiving;
  }
  get behindDoor() {
    const g = this.context;
    return g.zone.warehouse && this.canPickUp && !g.vault.open && !this.acrossRail && vault(g.player.pos) !== vault(this.position);
  }
  get viaReader() {
    return this.parcel.kind === 'home' && this.behindDoor && this.context.vault.canScanCard;
  }
  get canDrop() {
    const g = this.context;
    return (
      !g.lift.departing && g.door10.progress === 1 && !g.door10.crossingRequested && this.carried && !g.player.hidden && !g.player.route.length && !g.outcome && !g.player.queued
    );
  }
  get acrossRail() {
    const g = this.context;
    const farSide = g.passages.exit('rail', g.player.pos);
    return !!farSide && this.canPickUp && this.parcel.kind === 'floor' && same(this.parcel.p, farSide);
  }
  floorCase(p: Point, receiving = this.context.door10.inside): CaseState {
    return receiving ? { kind: 'floor', p, receiving: true } : { kind: 'floor', p };
  }
  drop() {
    const g = this.context;
    if (!this.canDrop) return false;
    this.parcel = this.floorCase(g.player.pos);
    g.events.showEffect({ item: 'case', p: g.player.pos, q: g.player.pos, t: g.time, kind: 'drop' });
    g.player.select();
    g.events.record('Оставил кейс');
    g.events.play('step');
    g.events.note('Кейс на полу. Коснись К-17, чтобы забрать', 'feedback', 'Кейс на полу');
    return true;
  }
  land() {
    const g = this.context;
    if (this.parcel.kind === 'flight' && g.time >= this.parcel.lands) {
      const p = this.parcel.to;
      this.parcel = this.floorCase(p, !!this.parcel.receiving);
      g.events.play('impact');
      if (g.events.noise(p, caseImpact, this.inReceiving)) g.events.note('Охранник услышал удар кейса');
    }
  }

  recover() {
    const g = this.context;
    this.parcel = { kind: 'guard' };
    g.player.cancelItem('case');
    g.events.play('coin');
    g.events.note('Охранник забрал К-17 и несёт его обратно');
  }

  restore(delivery: boolean) {
    const g = this.context;
    if (delivery) {
      this.parcel = this.floorCase(receivingDoor.hall, false);
      g.events.note('Охранник оставил кейс у двери 10');
      return;
    }
    this.parcel = { kind: 'home' };
    g.security.clearCargoAlert();
    if (!g.door10.inside) g.events.play('step');
    g.events.note('К-17 снова в хранилище');
  }

  pickUp() {
    const g = this.context;
    g.security.checkSensors();
    this.parcel = { kind: 'ren' };
    if (!g.security.alarm)
      g.events.note(
        g.security.diagnosticLeft ? 'Кейс у тебя. Скоро охрана узнает о пропаже' : 'Кейс у тебя. Вернись в лифт',
        'feedback', g.security.diagnosticLeft ? 'Кейс у тебя. Скоро охрана узнает о пропаже' : 'Кейс у тебя',
      );
  }

  throwAcross(to: Point) {
    const g = this.context;
    this.parcel = {
      kind: 'flight', from: g.player.pos, to, start: g.time, lands: g.time + 0.78,
      ...(g.door10.inside ? { receiving: true } : {}),
    };
  }

  catchAfterJump() { this.parcel = { kind: 'ren' }; }
  placeInBay(p: Point) { this.parcel = { kind: 'floor', p, receiving: true }; }

  restoreForForecast(source: this) {
    this.parcel = { ...source.parcel };
  }
}
