import { driveNoise } from '../guard-actions';
import type { GuardView } from '../guard';
import type {
  CargoView, EventsCommands, PatrolCommands, PatrolView, PlayerView, SecurityView, VentilationView,
} from '../ports';
import { Point, pt, pace, dist, same, fixed, barrelStop, cartBeat, rattleDuration } from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly cargo: Pick<CargoView, 'inReceiving' | 'parcel'>;
  readonly events: Pick<EventsCommands, 'noise' | 'note' | 'play' | 'respond' | 'showEffect'>;
  readonly patrol: Pick<PatrolView, 'mode' | 'next'> & Pick<PatrolCommands, 'assign' | 'resume'>;
  readonly patrolGuard: Pick<GuardView, 'inside' | 'pos' | 'pursuit'>;
  readonly player: Pick<PlayerView, 'pos'>;
  readonly security: Pick<SecurityView, 'caseProtected' | 'circuit'>;
  readonly time: number;
  readonly ventilation: Pick<VentilationView, 'ductEnabled'>;
};

export class WarehouseProps extends SessionSystem<Dependencies> {
  barrelMovedAt = -Infinity;
  get barrel() {
    return this.barrelMovedAt === -Infinity ? fixed.service : barrelStop;
  }
  get canShiftBarrel() {
    const g = this.context;
    return g.security.caseProtected && this.barrel === fixed.service;
  }
  get canService() {
    const g = this.context;
    const routeOpen = g.ventilation.ductEnabled && g.security.circuit === 'off' && g.cargo.parcel.kind === 'home';
    return this.barrel === barrelStop && (g.security.caseProtected || routeOpen);
  }
  cartRattleUntil = 0;
  get rattlePhase() {
    return this.rattle / cartBeat;
  }
  get rattle() {
    const g = this.context;
    return Math.max(0, this.cartRattleUntil - g.time);
  }
  get barrelBlocked() {
    const g = this.context;
    return !!(
      (!g.patrolGuard.inside && dist(g.patrolGuard.pos, barrelStop) < 0.94) ||
      (g.patrol.next && same(g.patrol.next, barrelStop)) ||
      (g.cargo.parcel.kind === 'floor' && same(g.cargo.parcel.p, barrelStop))
    );
  }
  shiftBarrel() {
    const g = this.context;
    if (this.barrelBlocked) {
      g.events.respond('barrel', 'blocked', 'Нет места', 'Бочку некуда сдвинуть');
      return false;
    }
    this.barrelMovedAt = g.time;
    const masked = this.muffled(fixed.service);
    const heard = !masked && g.events.noise(fixed.service, driveNoise);
    g.events.respond('barrel', 'accepted', masked ? 'Шум заглушён' : heard ? 'Скрежет услышан' : 'Скрежет',
      masked
        ? 'Грохот платформы заглушил скрежет'
        : heard
        ? 'Охранник услышал скрежет'
        : 'Бочка со скрежетом сдвинулась',
    );
    return true;
  }
  muffled(p: Point) {
    const g = this.context;
    return this.rattle > 0 && dist(p, this.cart) <= 3.35 && dist(g.patrolGuard.pos, this.cart) <= 4.5;
  }
  private readonly cartStartX = 5;
  cart = pt(this.cartStartX, 5);
  get cartMoved() {
    return this.cart.x !== this.cartStartX;
  }
  power = true;
  radioAt = 0;
  rangAt = -10;
  canRoll(dir: number) {
    const g = this.context;
    const x = this.cart.x + dir;
    return (
      dir === -1 &&
      x >= 3 &&
      !(g.cargo.parcel.kind === 'floor' && !g.cargo.inReceiving && same(g.cargo.parcel.p, pt(x, 5)))
    );
  }
  pushDirection(from: Point, requested = 0) {
    const dir = requested || -1;
    const x = this.cart.x + dir;
    return this.canRoll(dir) && !same(from, pt(x, 5)) ? dir : 0;
  }
  playRattle(before: number) {
    const g = this.context;
    if (
      this.rattle &&
      Math.floor((this.cartRattleUntil - before) / cartBeat) > Math.floor(this.rattlePhase) &&
      this.rattle < rattleDuration - 0.6 * pace
    )
      g.events.play('cart');
  }
  ringRadio() {
    const g = this.context;
    if (this.radioAt && g.time >= this.radioAt) {
      this.radioAt = 0;
      this.rangAt = g.time;
      g.events.noise(pt(1, 6), 10);
      g.events.play('radio');
    }
  }

  cartBlocked(dest: Point, player: Point) {
    const g = this.context;
    return dist(player, dest) < .85 || (!g.patrolGuard.inside && dist(g.patrolGuard.pos, dest) < 1) ||
      !!(g.patrol.next && same(g.patrol.next, dest));
  }
  roll(p: Point, magnet: boolean, dir: number) {
    const g = this.context;
    const x = p.x + (magnet ? Math.sign(g.player.pos.x - p.x) : Math.sign(dir));
    const dest = pt(x, 5);
    if (
      !this.canRoll(x - p.x) ||
      this.cartBlocked(dest, g.player.pos)
    ) {
      g.events.respond('cart', 'blocked', 'Путь занят', 'Платформа упирается. Освободи рельс');
      return false;
    }
    this.cart = dest;
    g.events.showEffect({ item: 'cart', p, q: dest, t: g.time, kind: 'cart' });
    this.cartRattleUntil = g.time + (magnet ? 0 : rattleDuration);
    const heard = g.events.noise(dest, magnet ? 2.25 : 4);
    if (g.patrol.mode !== 'aim')
      g.events.note(
        !magnet
          ? 'Грохот заглушает шаги и скрежет рядом'
          : heard
          ? 'Охранник услышал удар'
          : 'Присядь за платформой',
        !magnet ? 'scene' : !heard ? 'advice' : 'feedback',
      );
    return true;
  }

  toggleRadio() {
    const g = this.context;
    this.radioAt = this.radioAt ? 0 : g.time + 3;
    g.events.respond('radio', 'accepted', this.radioAt ? '' : 'Отменено', this.radioAt ? 'Музыка через 4 с. Уходи от радио' : 'Таймер отменён');
  }

  togglePower() {
    const g = this.context;
    this.power = !this.power;
    g.events.respond('light', 'accepted', this.power ? 'Свет включён' : 'Свет погашен',
      this.power
        ? 'Свет включён'
        : g.patrol.mode === 'aim' || g.patrol.mode === 'report' || g.patrol.mode === 'returnCase'
        ? 'Свет погашен'
        : 'Свет погашен. Охранник идёт к щитку',
    );
    if (!this.power && !g.patrolGuard.pursuit && g.patrol.mode !== 'aim' && g.patrol.mode !== 'report' && g.patrol.mode !== 'returnCase')
      g.patrol.assign('repair', pt(7, 1), 1.2);
    if (this.power && g.patrol.mode === 'repair') g.patrol.resume();
  }

  restorePower() { this.power = true; }
  clearHatch() { this.barrelMovedAt = -1; }

  restoreForForecast(source: this) {
    this.barrelMovedAt = source.barrelMovedAt;
    this.cartRattleUntil = source.cartRattleUntil;
    this.cart = source.cart;
    this.power = source.power;
    this.radioAt = source.radioAt;
    this.rangAt = source.rangAt;
  }
}
