import type { GuardView } from '../guard';
import type {
  CargoView, EquipmentCommands, EventsCommands, PassagesView, PatrolCommands, PatrolView,
  PlayerCommands, PlayerView, RadioCommands, ReceivingDoorView, SecurityView, VaultCommands,
  VaultView,
} from '../ports';
import { crossing } from '../rooms';
import {
  Point, pace, seconds, dist, angle, same, fixed, machines, Machine, steam, spareCard, cardMount,
  bayLine, liftPost,
  type Outcome,
} from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly cargo: Pick<CargoView, 'parcel'>;
  readonly radio: Pick<RadioCommands, 'interrupt'>;
  readonly door10: Pick<ReceivingDoorView, 'inside'>;
  readonly vault: Pick<VaultView, 'hasCard'> & Pick<VaultCommands, 'collectCard'>;
  readonly equipment: Pick<EquipmentCommands, 'collectChance'>;
  readonly events: Pick<EventsCommands, 'note' | 'play' | 'record' | 'respond' | 'showEffect'>;
  readonly locked: boolean;
  readonly outcome: Outcome;
  readonly passages: Pick<PassagesView, 'transit'>;
  readonly patrol: Pick<PatrolView, 'mode' | 'target'> & Pick<PatrolCommands, 'assign'>;
  readonly patrolGuard: Pick<GuardView, 'inside' | 'pursuit'>;
  readonly player: Pick<PlayerView, 'pos' | 'quiet' | 'route'> & Pick<PlayerCommands, 'face' | 'go'>;
  readonly security: Pick<SecurityView, 'alarm'>;
  readonly time: number;
  readonly watch?: { inspectBelt(): void };
};

export class ReceivingStation extends SessionSystem<Dependencies> {
  order?: Machine;
  private purgeAt = -Infinity;
  private beltAt = -Infinity;
  radioCut = false;
  cacheEmpty = false;
  private shipmentAt = 0;
  get steamLeft() {
    const g = this.context;
    return Math.max(0, 8 - seconds(g.time - this.purgeAt));
  }
  get beltProgress() {
    const g = this.context;
    return Math.min(1, seconds(g.time - this.beltAt) / 3);
  }
  get divertingPatrol() {
    const g = this.context;
    return (g.patrol.mode === 'investigate' && same(g.patrol.target, liftPost)) ||
      (g.patrol.mode === 'inspect' && same(g.patrol.target, fixed.lift));
  }
  spent(id: Machine) {
    return (id === 'relay' && this.radioCut) || (id === 'cache' && this.cacheEmpty);
  }
  machineDelay(id: Machine) {
    const g = this.context;
    if (id === 'relay' || id === 'cache') return 0;
    return Math.max(0, (id === 'purge' ? 14 : 16) - seconds(g.time - (id === 'purge' ? this.purgeAt : this.beltAt)));
  }
  operate(id: Machine, paused = false) {
    const g = this.context;
    if (!g.watch || !g.door10.inside || g.passages.transit || g.locked) return;
    if (this.spent(id)) {
      g.events.note(id === 'relay' ? 'Связь отключена' : 'Отсек пуст');
      return;
    }
    if (this.machineDelay(id)) {
      g.events.respond(id, 'denied', 'Ещё ' + Math.ceil(this.machineDelay(id)) + ' с', machines[id].label + ' · Повтор через ' + Math.ceil(this.machineDelay(id)) + ' с');
      return;
    }
    if (g.player.go(machines[id].at, paused)) this.order = id;
  }
  purge() {
    const g = this.context;
    this.purgeAt = g.time;
    g.events.play('vent');
    g.events.respond('purge', 'accepted', 'Пар · 8 с', 'Пар прикрывает подход к коробу · 8 с');
  }
  private startMachine(id: Machine) {
    const g = this.context;
    this.order = undefined;
    const { at, panel, label } = machines[id];
    if (!g.door10.inside || !same(g.player.pos, at) || this.machineDelay(id)) return;
    g.player.face(angle(at, panel));
    g.events.showEffect({ kind: 'use', p: at, q: panel, t: g.time });
    g.events.record(label);
    if (id === 'purge') {
      this.purge();
    } else if (id === 'relay') {
      this.radioCut = true;
      g.radio.interrupt();
      g.events.play('power');
      g.events.respond('relay', 'accepted', 'Связь отключена', 'Рация отключена. В одной комнате охрана слышит окрик');
    } else if (id === 'cache') {
      g.equipment.collectChance();
      this.cacheEmpty = true;
      g.events.play('coin');
      g.events.respond('cache', 'accepted', '+1 шанс', '«Последний шанс» · Дополнительный заряд до конца вылазки');
    } else {
      this.beltAt = g.time;
      this.shipmentAt = g.time + 3 * pace;
      g.events.play('terminal');
      g.events.play('cart');
      g.watch!.inspectBelt();
      g.events.respond('belt', 'accepted', 'Отгрузка', 'Ложная отгрузка · Вызов к лифту через 3 с');
    }
  }
  private requestPickup() {
    const g = this.context;
    this.shipmentAt = 0;
    g.events.play('terminal');
    // The wired dispatch desk cannot interrupt a pursuit or a security task.
    if (g.patrolGuard.inside || g.patrolGuard.pursuit || g.security.alarm || g.cargo.parcel.kind === 'guard' ||
        !['patrol', 'investigate', 'search', 'inspect'].includes(g.patrol.mode)) {
      g.events.note('Вызов к лифту остался без ответа');
      return;
    }
    g.patrol.assign('investigate', liftPost);
    g.events.note('Патрульный уходит к лифту');
  }
  baySight(a: Point, b: Point) {
    const g = this.context;
    if (!bayLine(a, b, g.player.quiet)) return false;
    if (!this.steamLeft || dist(a, b) < .75) return true;
    const y = crossing(a, b, 'x', steam.x);
    return y < steam.from || y > steam.to;
  }
  readonly cabinet: { openedAt?: number; collecting: boolean; empty: boolean } = {
    collecting: false, empty: false,
  };
  private updateCabinet() {
    const g = this.context;
    if (this.cabinet.collecting && !g.player.route.length) {
      if (!g.door10.inside || !same(g.player.pos, spareCard) || g.vault.hasCard || g.outcome) {
        this.cabinet.collecting = false;
      } else if (this.cabinet.openedAt === undefined) {
        this.cabinet.openedAt = g.time;
        g.player.face(angle(g.player.pos, cardMount.p));
        g.events.showEffect({ kind: 'use', p: g.player.pos, q: cardMount.p, t: g.time });
        g.events.play('terminal');
      } else if (g.time - this.cabinet.openedAt >= .68 * pace) {
        this.cabinet.collecting = false;
        this.cabinet.empty = true;
        g.vault.collectCard();
        g.player.face(angle(g.player.pos, cardMount.p));
        g.events.showEffect({ kind: 'use', p: g.player.pos, q: cardMount.p, t: g.time });
        g.events.respond('cabinet', 'accepted', '+ №09', 'Запасной пропуск №09 · Приложи к двери хранилища');
        g.events.play('coin');
        g.events.record('Запасной пропуск №09');
      }
    }
  }
  get cabinetOpen() {
    const g = this.context;
    return this.cabinet.openedAt === undefined ? 0 : Math.min(1, seconds(g.time - this.cabinet.openedAt) / .42);
  }
  collectSpare(paused = false) {
    const g = this.context;
    if (!g.watch || !g.door10.inside || g.vault.hasCard || g.passages.transit) return;
    if (g.player.go(spareCard, paused)) this.cabinet.collecting = true;
  }
  dispatch() {
    const g = this.context;
    if (this.shipmentAt && g.time >= this.shipmentAt) this.requestPickup();
  }
  resolveOrders() {
    const g = this.context;
    if (this.order && !g.player.route.length) this.startMachine(this.order);
    this.updateCabinet();
  }

  cancelOrder() { this.order = undefined; }
  cancelPickupAndOrder() {
    this.cancelOrder();
    this.cabinet.collecting = false;
  }

  restoreForForecast(source: this) {
    this.purgeAt = source.purgeAt;
    this.beltAt = source.beltAt;
    this.radioCut = source.radioCut;
    this.cacheEmpty = source.cacheEmpty;
    this.shipmentAt = source.shipmentAt;
    this.order = undefined;
    this.cabinet.openedAt = source.cabinet.openedAt;
    this.cabinet.empty = source.cabinet.empty;
    this.cabinet.collecting = false;
  }
}
