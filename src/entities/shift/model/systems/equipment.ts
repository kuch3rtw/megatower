import type { GuardView } from '../guard';
import type {
  CargoView, EventsCommands, LiftView, PatrolView, PlayerCommands, PlayerView, ReceivingDoorView,
  SecurityCommands, TargetsView, TheftCommands, VaultView, VentilationCommands, WarehousePropsView,
  ZoneView,
} from '../ports';
import { Point, dist, angle, same, cloakDuration, Mod, Item, receivingFloor, receivingRay, clear, ray } from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly zone: Pick<ZoneView, 'receiving' | 'warehouse'>;
  readonly targets: Pick<TargetsView, 'at'>;
  readonly cargo: Pick<CargoView, 'canPickUp' | 'parcel'>;
  readonly delivery: boolean;
  readonly door10: Pick<ReceivingDoorView, 'inside'>;
  readonly vault: Pick<VaultView, 'canOperateVault' | 'open'>;
  readonly events: Pick<EventsCommands, 'clearMessage' | 'noise' | 'note' | 'play' | 'record' | 'showEffect'>;
  readonly lift: Pick<LiftView, 'ascending'>;
  readonly loadout: readonly Mod[];
  readonly locked: boolean;
  readonly patrol: Pick<PatrolView, 'mode'>;
  readonly patrolGuard: Pick<GuardView, 'inside' | 'pos'>;
  readonly player: Pick<PlayerView, 'hidden' | 'pos' | 'quiet' | 'route'> &
    Pick<PlayerCommands, 'face' | 'relocate' | 'select'>;
  readonly props: Pick<WarehousePropsView, 'barrel' | 'canRoll' | 'cart'>;
  readonly security: Pick<SecurityCommands, 'checkSensors'>;
  readonly started: boolean;
  readonly theft: Pick<TheftCommands, 'cancel'>;
  readonly time: number;
  readonly ventilation: Pick<VentilationCommands, 'discoverGrate'>;
};

export class Equipment extends SessionSystem<Dependencies> {
  extraChance = false;
  boltsLeft = 1;
  bolt?: { from: Point; to: Point; launched: number; lands: number };
  optic = false;
  ready = { blink: 0, magnet: 0 };
  armor = false;
  private cloakUntil = 0;
  get chanceReady() {
    const g = this.context;
    return this.extraChance || (this.cloakUntil === 0 && g.loadout.includes('chance'));
  }
  useChance() {
    const g = this.context;
    if (this.cloakUntil !== 0 || !g.loadout.includes('chance')) this.extraChance = false;
    this.cloakUntil = g.time + cloakDuration;
  }
  get cloakLeft() {
    const g = this.context;
    return Math.max(0, this.cloakUntil - g.time);
  }
  shieldUntil = 0;
  activate(mod: Mod) {
    const g = this.context;
    if (
      (!g.zone.warehouse && !g.zone.receiving) ||
      g.locked ||
      g.lift.ascending ||
      mod === 'chance' ||
      !g.loadout.includes(mod)
    )
      return false;
    if (mod === 'optic') {
      this.optic = !this.optic;
      if (this.optic) g.events.record('Оптика');
      return true;
    }
    return !g.player.hidden && !g.player.route.length && this.ready[mod] <= g.time;
  }
  get canThrow() {
    const g = this.context;
    return (
      g.zone.warehouse &&
      g.started &&
      !g.lift.ascending &&
      !g.locked &&
      !g.player.hidden &&
      !g.player.route.length &&
      this.boltsLeft > 0 && (!this.bolt || g.time >= this.bolt.lands)
    );
  }
  canThrowTo(p: Point) {
    const g = this.context;
    return (
      this.canThrow &&
      clear(g, p) &&
      !same(g.player.pos, p) &&
      dist(g.player.pos, p) <= 4.5 &&
      ray(g, g.player.pos, p)
    );
  }
  throwBolt(p: Point) {
    const g = this.context;
    if (!this.canThrowTo(p)) {
      g.events.note('Бросай на свободный пол в прямой видимости', 'feedback', 'Сюда нельзя бросить');
      return false;
    }
    g.theft.cancel();
    this.boltsLeft--;
    this.bolt = {
      from: g.player.pos,
      to: p,
      launched: g.time,
      lands: g.time + 0.32 + 0.1 * dist(g.player.pos, p),
    };
    g.player.face(angle(g.player.pos, p));
    g.player.select();
    g.events.clearMessage();
    g.events.record('Бросок гайки');
    return true;
  }
  canBlink(p: Point) {
    const g = this.context;
    if (g.door10.inside) {
      const d = dist(p, g.player.pos);
      return g.zone.receiving && receivingFloor(p) && d > 0 && d <= 3.25 && receivingRay(g.player.pos, p);
    }
    return (
      clear(g, p) &&
      dist(p, g.player.pos) > 0 &&
      dist(p, g.player.pos) <= 3.25 &&
      (g.patrolGuard.inside || dist(g.patrolGuard.pos, p) > 0.72) &&
      ray(g, g.player.pos, p)
    );
  }
  blink(p: Point) {
    const g = this.context;
    if (!this.activate('blink') || !this.canBlink(p)) {
      g.events.note('Выбери подсвеченное место в прямой видимости', 'feedback', 'Точка недоступна');
      return false;
    }
    g.theft.cancel();
    g.events.showEffect({ p: g.player.pos, q: p, t: g.time, kind: 'blink' });
    g.player.face(angle(g.player.pos, p));
    g.player.relocate(p, !g.door10.inside);
    this.ready.blink = g.time + 5;
    g.events.play('vent');
    g.events.record('Скачок');
    g.events.clearMessage();
    g.ventilation.discoverGrate();
    g.security.checkSensors();
    return true;
  }
  magnetic(id: Item) {
    const g = this.context;
    if (g.door10.inside) {
      const target = g.targets.at('case');
      return g.delivery && id === 'case' && g.cargo.canPickUp &&
        dist(g.player.pos, target) <= 3.3 && receivingRay(g.player.pos, target);
    }
    if (id === 'cart' && !g.props.canRoll(Math.sign(g.player.pos.x - g.props.cart.x))) return false;
    if (id === 'door' && (!g.vault.canOperateVault || !g.vault.open)) return false;
    const p = g.targets.at(id);
    // The powered cradle is just within reach from the far rail. A loose
    // case still needs to be within the ordinary pickup radius.
    const reach = id === 'case' && g.cargo.parcel.kind === 'home' ? 4.5 : 3.3;
    return (
      ((id === 'case' && g.cargo.canPickUp) || id === 'cart' || id === 'door') &&
      dist(g.player.pos, p) <= reach &&
      ray(g, g.player.pos, p, id === 'door' ? undefined : p)
    );
  }
  landBolt(before: number) {
    const g = this.context;
    if (this.bolt && before < this.bolt.lands && g.time >= this.bolt.lands) {
      g.events.play('coin');
      const heard = g.events.noise(this.bolt.to, 5);
      if (g.patrol.mode !== 'aim') g.events.note(heard ? 'Охранник услышал звон гайки' : 'Звон остался без ответа');
    }
  }

  equipArmor(armored: boolean) { this.armor = armored; }
  breakArmor(until: number) {
    this.armor = false;
    this.shieldUntil = until;
  }

  collectBolt() { this.boltsLeft++; }
  collectChance() { this.extraChance = true; }
  coolMagnet(time: number) { this.ready.magnet = time + 4; }
  disableOptic() { this.optic = false; }

  restoreForForecast(source: this) {
    this.extraChance = source.extraChance;
    this.boltsLeft = source.boltsLeft;
    this.optic = source.optic;
    this.armor = source.armor;
    this.cloakUntil = source.cloakUntil;
    this.shieldUntil = source.shieldUntil;
    this.bolt = source.bolt && { ...source.bolt };
    this.ready.blink = source.ready.blink;
    this.ready.magnet = source.ready.magnet;
  }
}
