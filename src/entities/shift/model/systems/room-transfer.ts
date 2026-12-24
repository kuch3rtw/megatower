import type {
  CargoView, ChaseCommands, EventsCommands, LiftView, PassagesView, PlayerCommands, PlayerView,
  ReceivingDoorCommands, ReceivingDoorView, VentilationView,
} from '../ports';
import { pt, same, pi } from '../world';
import { SessionSystem } from './mission-system';

type TransferContext = {
  readonly receiving: boolean;
  readonly started: boolean;
  readonly locked: boolean;
  readonly delivery: boolean;
  readonly time: number;
  readonly door10: Pick<ReceivingDoorView, 'canEnterReceiving' | 'inside' | 'landing' | 'progress' | 'receivingBlocker'> &
    Pick<ReceivingDoorCommands, 'cancelCrossing' | 'cross' | 'requestCrossing'>;
  readonly ventilation: Pick<VentilationView, 'inside'>;
  readonly passages: Pick<PassagesView, 'transit' | 'waitingInside'>;
  readonly lift: Pick<LiftView, 'ascending'>;
  readonly cargo: Pick<CargoView, 'carried'>;
  readonly events: Pick<EventsCommands, 'clearEffect' | 'clearMessage' | 'respond' | 'showEffect' | 'signal'>;
  readonly player: Pick<PlayerView, 'hidden' | 'pos'> & Pick<PlayerCommands, 'face' | 'go'>;
  readonly chase: Pick<ChaseCommands, 'onRoomChange'>;
};

export class RoomTransfer extends SessionSystem<TransferContext> {
  get needsPass() {
    const { door10 } = this.context;
    return !door10.inside && !door10.canEnterReceiving;
  }
  private denyEntry() {
    this.context.events.respond('10', 'denied', 'Нужен №10', 'Возьми пропуск №10 у дежурного в голубом');
  }
  approach(paused = false) {
    const g = this.context;
    if (
      !g.receiving ||
      !g.started ||
      g.locked ||
      g.ventilation.inside ||
      (g.passages.transit && !g.passages.waitingInside) ||
      g.lift.ascending ||
      g.door10.progress < 1
    ) return;
    if (this.needsPass) return this.denyEntry();
    if (g.cargo.carried && !g.delivery) {
      g.events.respond('10', 'denied', 'С кейсом нельзя', 'Оставь кейс на складе');
      return;
    }
    const door = g.door10.landing;
    if (g.player.go(door, paused)) g.door10.requestCrossing();
  }
  crossReceiving() {
    const g = this.context;
    g.door10.cancelCrossing();
    const door = g.door10.landing;
    if (!same(g.player.pos, door) || (g.cargo.carried && !g.delivery) || g.player.hidden || g.passages.transit) return;
    if (this.needsPass) {
      g.player.face(pi);
      g.events.showEffect({ kind: 'use', p: g.player.pos, q: pt(6, .5), t: g.time });
      return this.denyEntry();
    }
    const blocker = g.door10.receivingBlocker;
    if (blocker) {
      g.events.respond('10', 'blocked', 'Проход занят',
        blocker === 'duty' ? 'Дай дежурному пройти' : blocker === 'patrol' ? 'Патрульный перекрыл проход' :
        'Охранник у двери. Подожди и коснись снова');
      return;
    }
    g.chase.onRoomChange(g.door10.inside);
    g.door10.cross();
    g.events.signal('10', 'accepted', g.door10.inside ? '№10 принят' : 'Выход');
    g.events.clearEffect();
    g.events.clearMessage();
  }
}
