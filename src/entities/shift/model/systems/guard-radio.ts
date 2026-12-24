import type { GuardHandle } from '../guard';
import type { EventsCommands, PatrolCommands, StationView } from '../ports';
import { Point, pt, pace } from '../world';
import { SessionSystem } from './mission-system';

type RadioPartner = Pick<GuardHandle, 'inside' | 'crossing' | 'pursuit' | 'startPursuit'>;

type Dependencies = {
  readonly bay: Pick<StationView, 'radioCut'>;
  readonly events: Pick<EventsCommands, 'note' | 'play'>;
  readonly linked: boolean;
  readonly patrol: Pick<PatrolCommands, 'assign' | 'clearWaypoint'>;
  readonly patrolGuard: RadioPartner;
  readonly time: number;
  readonly watch?: RadioPartner;
};

export class GuardRadio extends SessionSystem<Dependencies> {
  call?: { at: number; sender: boolean; room: boolean; point: Point; radio: boolean };
  reportUntil = 0;
  reportBy = false;
  report = '';
  radioSender?: boolean;
  notifyPartner(sender: boolean, room: boolean, point: Point) {
    const g = this.context;
    if (!g.linked || !g.watch || this.call) return;
    const radio = room !== (sender ? g.patrolGuard.inside : g.watch.inside);
    if (radio && g.bay.radioCut) {
      g.events.note('Нет связи · Напарник не получил вызов');
      return;
    }
    this.call = { sender, room, point, radio, at: g.time + (radio ? .75 * pace : 0) };
  }
  deliverCall() {
    const g = this.context;
    const call = this.call;
    if (!call || !g.watch || g.time < call.at || (!call.sender && g.watch.crossing)) return;
    this.call = undefined;
    const partner = call.sender ? g.patrolGuard : g.watch;
    if (partner.pursuit && (!partner.pursuit.home || partner.pursuit.crossing)) return;
    const bay = partner.inside;
    const coverDoor = bay !== call.room;
    const last = coverDoor ? (bay ? pt(3, 6) : pt(5, 1)) : call.point;
    partner.startPursuit(last, .28 * pace, coverDoor);
    if (partner === g.patrolGuard) {
      g.patrol.clearWaypoint();
      g.patrol.assign('pursue', last);
    }
    this.reportBy = call.sender;
    this.radioSender = call.radio ? call.sender : undefined;
    this.reportUntil = g.time + 1.8 * pace;
    this.report = call.radio ? (call.room ? 'Рация · В приёмке! К десятой!' : 'Рация · На складе! К десятой!') :
      'На помощь!';
    if (call.radio) g.events.play('dispatch');
  }
  interrupt() {
    if (this.call?.radio) this.call = undefined;
  }

  restoreForForecast(source: this) {
    this.reportUntil = source.reportUntil;
    this.reportBy = source.reportBy;
    this.report = source.report;
    this.radioSender = source.radioSender;
    this.call = source.call && { ...source.call };
  }
}
