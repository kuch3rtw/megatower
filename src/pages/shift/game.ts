import type { ObjectResponse } from './signals';
import type { MessageKind } from './hints';
import { warehouseRoute, receivingRoute } from './patrol';
import { bay as receivingLayout, hall, crossing, dirs, RoomLayout, findPath } from './rooms';
import { Guard, PatrolGuard, type Pursuit } from './guard';
import architecture from './architecture.json';
// Patrol and player share the same floor, doors and sight lines.
export type Point = { x: number; y: number };
export const pt = (x: number, y: number) => ({ x, y });
// Keep patrol, gestures and exposures on one clock. HUD durations use
// wall seconds at normal play speed.
export const pace = 0.75;
export const diagnosticDuration = 8 * pace;
const rideDuration = 1.7 * pace;
export const seconds = (duration: number) => duration / pace;
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const angle = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.y - a.y);
const round = (p: Point) => pt(Math.round(p.x), Math.round(p.y));
const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
export const controls = ['magnet', 'blink', 'optic'] as const;
export const gear = { magnet: 'Магнит', blink: 'Скачок', optic: 'Оптика', chance: 'Последний шанс' };
export const cloakDuration = 1.2 * pace;
export type Mod = keyof typeof gear;
export const mods = Object.keys(gear) as Mod[];
export const names = {
  case: 'Кейс К-17',
  barrel: 'Бочка',
  service: 'Сервисный лаз',
  door: 'Дверь 09',
  light: 'Щиток',
  computer: 'Компьютер',
  radio: 'Радио',
  locker: 'Шкаф',
  cart: 'Грузовая платформа',
  lift: 'Лифт',
  tunnel: 'Лаз под стеллажом',
  rail: 'Перила',
};
export type Item = keyof typeof names;
export const items = Object.keys(names) as Item[];
export const fixed = {
  case: pt(0, -1),
  service: architecture.duct.warehouse,
  door: pt(2, 2.5),
  light: pt(7, 0),
  computer: pt(5, 0),
  radio: pt(0, 6),
  locker: pt(0, 4),
  lift: pt(7, 7),
  tunnel: pt(7, 3),
  rail: hall.rail!.jump,
};
export const sensorRadius = 1.26;
// Normalized interval beneath the rack, shared by visibility and the crawl pose.
export const tunnelCover = { start: 0.18, end: 0.82 } as const;
// Both floors share the same horizontal coordinates. Fourteen ladder rungs separate them.
export const relayDepth = architecture.duct.depth;
export const { receivingOrigin, portal, duct } = architecture;
// B1 uses warehouse world coordinates. Both shafts sit directly below their hatches.
const farHatch = pt(duct.bay.x + receivingOrigin.x, duct.bay.y + receivingOrigin.y);
export const relay = {
  exit: fixed.service, duct: farHatch, ...duct.stations,
};
export const ventilation = new RoomLayout({
  floor: duct.floor,
  high: [], low: [], stock: [], coverShape: 'square',
});
// The walk grid stays discrete. Sample the swept elbow for the actual
// position and tangent, including turns back in the middle of the bend.
function ductTurn(p: Point) {
  for (const bend of [duct.bend, duct.returnBend]) {
    const sign = bend === duct.bend ? 1 : -1;
    const dx = (p.x-bend.x)*sign, dy = (p.y-bend.y)*sign;
    if (dx+dy >= bend.radius || dx<0 || dy<0) continue;
    const arc = (1+(dx-dy)/bend.radius)*Math.PI/4;
    return { bend, sign, arc };
  }
}
export function ductPosition(p: Point) {
  const turn = ductTurn(p);
  if (!turn) return p;
  const { bend, sign, arc } = turn, r = bend.radius*sign;
  return pt(bend.x+r*(1-Math.cos(arc)),bend.y+r*(1-Math.sin(arc)));
}
const sweepDuration = 5.2 * pace;
export const beamRadius = 0.74;
export type RelayAction = keyof typeof relay;
export const liftDrop = 2.54;
// The dispatch counter occupies the row between the two walkable landings.
const { warehouse } = architecture;
export const receivingDoor = {
  hall: pt(portal.x, portal.y + .5),
  room: pt(portal.x - receivingOrigin.x, warehouse.hallBack - receivingOrigin.y - .5),
};
const doorWalkSpeed = 2.1;
const stride = receivingDoor.hall.y - receivingOrigin.y - receivingDoor.room.y;
export const machines = {
  purge: { label: 'Продувка', hint: 'Прикрыть подход к пропуску', ...architecture.rooms.bay.panels.purge },
  belt: { label: 'Ложная отгрузка', hint: 'Вызвать патрульного к лифту', ...architecture.rooms.bay.panels.belt },
  relay: { label: 'Ретранслятор', hint: 'Отключить связь между комнатами', ...architecture.rooms.bay.panels.relay },
  cache: { label: 'Отсек S-8', hint: 'Обыскать отсек за посылками', ...architecture.rooms.bay.panels.cache },
};
export type Machine = keyof typeof machines;
export const machineIds = Object.keys(machines) as Machine[];
export const steam = architecture.steam;
export const receivingCase = pt(2, 1);
export const spareCard = pt(1, 1);
export const cardMount = { p: pt(.92, .02), height: 1.26 };
export const receivingRail = receivingLayout.rail!.center;
// Keep the walking speed through the threshold, regardless of the distance
// between the two landing cells. Switch local axes halfway through the step.
function thresholdStep(entering: boolean, remaining: number, duration: number) {
  const fraction = remaining / duration;
  const inside = fraction <= .5 ? entering : !entering;
  const door = inside ? receivingDoor.room : receivingDoor.hall;
  const offset = inside === entering ? fraction : 1 - fraction;
  return { inside, pos: pt(door.x, door.y + (inside ? 1 : -1) * offset * stride) };
}
export const receivingLandings = receivingLayout.rail!.landings;
export const bayMin = receivingLayout.min, bayMax = receivingLayout.max;
export const bayFootprint = (p: Point) => receivingLayout.contains(p, .5);
export const receivingFloor = (p: Point) => receivingLayout.open(p);
const receivingStep = (a: Point, b: Point) => receivingLayout.canStep(a, b);
function receivingRay(a: Point, b: Point) {
  return bayLine(a, b, true);
}
const barrelStop = pt(1, 7);
const cartBeat = 0.85 * pace;
const rattleDuration = 5 * pace;
export const blocks = hall.blocks;
// A crouch changes the guard's sight line, never collisions or implant range.
export function obstacles(s: Game, sight: boolean) {
  return sight && !s.quiet ? hall.high : [...blocks, s.cart, s.barrel];
}
export type Sound =
  | 'coin'
  | 'alarm'
  | 'siren'
  | 'power'
  | 'terminal'
  | 'countdown'
  | 'radio'
  | 'dispatch'
  | 'vent'
  | 'shot'
  | 'cart'
  | 'step'
  | 'impact'
  | 'scrape';
type CaseState =
  | { kind: 'home' | 'ren' | 'guard' }
  | { kind: 'floor'; p: Point; receiving?: boolean }
  | { kind: 'flight'; receiving?: boolean; from: Point; to: Point; start: number; lands: number };
type Crossing = {
  id: Passage | 'service' | 'duct';
  up?: boolean;
  from: Point;
  to: Point;
  t: number;
  duration: number;
  thrown?: boolean;
  hold?: boolean;
  heldAt?: number;
  scraped?: boolean;
};
export const vault = (p: Point) => p.x <= 3 && p.y <= 2;
const threshold = pt(2, 3),
  inside = pt(2, 2),
  inspectionPoint = pt(2, 1),
  liftPost = pt(6, 6),
  pedestal = pt(1, -1);
const liftWatchDuration = 6 * pace;
const caseImpact = 5;
export const passages = {
  tunnel: [pt(fixed.tunnel.x, fixed.tunnel.y + 1), pt(fixed.tunnel.x, fixed.tunnel.y - 1)],
  rail: hall.rail!.landings,
};
export type Passage = keyof typeof passages;
export function otherSide(id: Passage, p: Point) {
  const [a, b] = passages[id];
  return same(a, p) ? b : same(b, p) ? a : undefined;
}
type Mode =
  | 'patrol'
  | 'investigate'
  | 'inspect'
  | 'aim'
  | 'pursue'
  | 'report'
  | 'search'
  | 'sweep'
  | 'repair'
  | 'respond'
  | 'intercept'
  | 'watchLift'
  | 'checkExit'
  | 'checkDoor'
  | 'seal'
  | 'recover'
  | 'returnCase';
const pi = Math.PI;
const rackHeading = 1.9;
const entrance = warehouseRoute.stops[warehouseRoute.index('entrance')];
const circuit = receivingRoute(receivingDoor, machines.belt.at, spareCard, cardMount.p);
export const firstCell = hall.min, lastCell = hall.max;
export const onFloor = (p: Point) => hall.contains(p);
const movingProp = (s: Game, p: Point) => same(p, s.barrel) || same(p, s.cart);
export const clear = (s: Game, p: Point) => hall.open(p) && !movingProp(s, p);
export const boundaryDistance = (a: Point, dx: number, dy: number) => hall.boundary(a, dx, dy);
// The drawn sector and the visibility test must agree even at the exact
// corner. Normalizing a diagonal ray can put x a few ulps past the edge.
export function wallAt(s: Game, x: number) {
  return x <= 3.5 + 1e-10 && (!s.open || Math.abs(x - 2) > 0.47 + 1e-10);
}
function wall(s: Game, a: Point, b: Point) {
  return wallAt(s, crossing(a, b, 'y', 2.5));
}
function passable(s: Game, from: Point, to: Point) {
  return hall.canStep(from, to) && !movingProp(s, to) && !wall(s, from, to);
}
export function path(s: Game, from: Point, to: Point) {
  if (movingProp(s, to)) return;
  return hall.route(from, to, (a,b) => movingProp(s, b) || wall(s, a, b));
}
// Aiming at hardware mounted just beyond a wall is allowed. The same
// physical cover still applies between the runner and that control.
export function ray(s: Game, a: Point, b: Point, ignore?: Point, sight = false) {
  if (b !== fixed.door && wall(s, a, b)) return false;
  const walls = b !== fixed.light && b !== fixed.locker && b !== fixed.radio;
  const d = dist(a,b);
  if (!d) return true;
  return hall.distance(a, (b.x-a.x)/d, (b.y-a.y)/d, obstacles(s, sight), ignore, walls) >= d - 1e-8;
}
function advance(p: Point, q: Point, amount: number) {
  const f = Math.min(1, amount / (dist(p, q) || 1));
  return f === 1 ? q : pt(p.x + (q.x - p.x) * f, p.y + (q.y - p.y) * f);
}
// Every pursuer owns a separate last sighting and finishes grid edges even
// when the target disappears mid-step. All durations use the simulation clock.
const reactionTime = .65 * pace;
export const gripTime = .2 * pace;
const checkTime = 1.6 * pace;
export class Game {
  readonly patrolGuard = new PatrolGuard(entrance.p, rackHeading, entrance.wait, warehouseRoute);
  // Existing warehouse tasks use these names; the guard is the sole state owner.
  get pursuit() { return this.patrolGuard.pursuit; }
  set pursuit(p: Pursuit | undefined) { this.patrolGuard.pursuit = p; }
  get guardInside() { return this.patrolGuard.inside; }
  set guardInside(v: boolean) { this.patrolGuard.inside = v; }
  readonly capture: boolean;
  readonly linked: boolean;
  readonly receiving: boolean;
  readonly delivery: boolean;
  private call?: { at: number; sender: boolean; room: boolean; point: Point; radio: boolean };
  reportUntil = 0;
  reportBy = false;
  report = '';
  radioSender?: boolean;
  get incoming() {
    return !!(this.pursuit?.through && !this.pursuit.home && this.guardInside !== this.inReceiving) ||
      !!(this.watch?.pursuit?.through && this.watch.inside !== this.inReceiving);
  }
  get localChase() {
    const patrol = !this.inRelay && !this.changingFloor && this.guardInside === this.inReceiving &&
      !this.pursuit?.home ? this.pursuit : undefined;
    const duty = this.watch?.inside === this.inReceiving && !this.inRelay ? this.watch.pursuit : undefined;
    if (!patrol || !duty) return patrol ?? duty;
    if (!!patrol.lost !== !!duty.lost) return patrol.lost ? duty : patrol;
    return dist(this.guard, this.pos) < dist(this.watch!.pos, this.pos) ? patrol : duty;
  }
  get chaseDistance() {
    return dist(this.localChase === this.pursuit ? this.guard : this.watch!.pos, this.pos);
  }
  get detained() {
    return this.outcome === 'lost' && this.capture && ((this.pursuit?.grip ?? 0) >= gripTime || (this.watch?.pursuit?.grip ?? 0) >= gripTime);
  }
  time = 0;
  started = false;
  outcome: '' | 'lost' | 'won' = '';
  reason = '';
  pos = pt(6, 7);
  facing = pi;
  route: Point[] = [];
  focus?: Item;
  queued?: { id: Item; state: boolean; dir: number; label: string };
  quiet = false;
  hidden = false;
  leavingLocker = false;
  parcel: CaseState = { kind: 'home' };
  get cargo() {
    return this.parcel.kind === 'ren';
  }
  get canPickUp() {
    return (this.parcel.kind === 'home' && !this.inReceiving) ||
      (this.parcel.kind === 'floor' && this.inReceiving === this.caseInReceiving);
  }
  get caseInReceiving() {
    return (this.parcel.kind === 'floor' || this.parcel.kind === 'flight') && !!this.parcel.receiving;
  }
  get receivingControls() {
    return (this.delivery || !!this.watch) && this.inReceiving && !this.changingFloor;
  }
  private canInteract(id: Item) {
    return this.warehouseControls || (this.receivingControls && (id === 'rail' || id === 'case'));
  }
  private passageExit(id: Passage, from: Point) {
    if (!this.inReceiving) return otherSide(id, from);
    const [a, b] = receivingLandings;
    if (id === 'rail') return same(from, a) ? b : same(from, b) ? a : undefined;
  }
  get caseBehindDoor() {
    return this.warehouseControls && this.canPickUp && !this.open && !this.caseAcrossRail && vault(this.pos) !== vault(this.at('case'));
  }
  circuit: 'armed' | 'off' | 'alarm' = 'armed';
  // An authorized opening bypasses the beams only for the life of the opening.
  // The relay and a latched alarm survive a complete open/close cycle.
  get security() {
    return this.circuit === 'armed' && (this.open || this.shutterTravel > 0) ? 'off' : this.circuit;
  }
  private doorVisit?: 'scan' | 'inspected';
  readonly watch?: ReceivingWatch;
  get guards(): readonly Guard[] {
    return this.watch ? [this.patrolGuard, this.watch] : [this.patrolGuard];
  }
  hasCard = false;
  // Access and the loss of the original badge are separate facts.
  hasTen = false;
  get canEnterReceiving() {
    return !this.watch || this.hasTen;
  }
  get guardHasCard() {
    return !this.hasCard || this.cabinet.empty;
  }
  machineOrder?: Machine;
  private purgeAt = -Infinity;
  private beltAt = -Infinity;
  radioCut = false;
  cacheEmpty = false;
  private extraChance = false;
  private shipmentAt = 0;
  get steamLeft() {
    return Math.max(0, 8 - seconds(this.time - this.purgeAt));
  }
  get beltProgress() {
    return Math.min(1, seconds(this.time - this.beltAt) / 3);
  }
  get divertingPatrol() {
    return (this.mode === 'investigate' && same(this.target, liftPost)) ||
      (this.mode === 'inspect' && same(this.target, fixed.lift));
  }
  spent(id: Machine) {
    return (id === 'relay' && this.radioCut) || (id === 'cache' && this.cacheEmpty);
  }
  machineDelay(id: Machine) {
    if (id === 'relay' || id === 'cache') return 0;
    return Math.max(0, (id === 'purge' ? 14 : 16) - seconds(this.time - (id === 'purge' ? this.purgeAt : this.beltAt)));
  }
  operate(id: Machine, paused = false) {
    if (!this.watch || !this.inReceiving || this.transit || this.locked) return;
    if (this.spent(id)) {
      this.note(id === 'relay' ? 'Связь отключена' : 'Отсек пуст');
      return;
    }
    if (this.machineDelay(id)) {
      this.respond(id, 'denied', 'Ещё ' + Math.ceil(this.machineDelay(id)) + ' с', machines[id].label + ' · Повтор через ' + Math.ceil(this.machineDelay(id)) + ' с');
      return;
    }
    if (this.go(machines[id].at, paused)) this.machineOrder = id;
  }
  private purge() {
    this.purgeAt = this.time;
    this.audio.push('vent');
    this.respond('purge', 'accepted', 'Пар · 8 с', 'Пар прикрывает подход к коробу · 8 с');
  }
  private startMachine(id: Machine) {
    this.machineOrder = undefined;
    const { at, panel, label } = machines[id];
    if (!this.inReceiving || !same(this.pos, at) || this.machineDelay(id)) return;
    this.facing = angle(at, panel);
    this.effect = { kind: 'use', p: at, q: panel, t: this.time };
    this.record(label);
    if (id === 'purge') {
      this.purge();
    } else if (id === 'relay') {
      this.radioCut = true;
      if (this.call?.radio) this.call = undefined;
      this.audio.push('power');
      this.respond('relay', 'accepted', 'Связь отключена', 'Рация отключена. В одной комнате охрана слышит окрик');
    } else if (id === 'cache') {
      this.cacheEmpty = this.extraChance = true;
      this.audio.push('coin');
      this.respond('cache', 'accepted', '+1 шанс', '«Последний шанс» · Дополнительный заряд до конца вылазки');
    } else {
      this.beltAt = this.time;
      this.shipmentAt = this.time + 3 * pace;
      this.audio.push('terminal', 'cart');
      this.watch!.inspectBelt();
      this.respond('belt', 'accepted', 'Отгрузка', 'Ложная отгрузка · Вызов к лифту через 3 с');
    }
  }
  private requestPickup() {
    this.shipmentAt = 0;
    this.audio.push('terminal');
    // The wired dispatch desk cannot interrupt a pursuit or a security task.
    if (this.guardInside || this.pursuit || this.alarm || this.parcel.kind === 'guard' ||
        !['patrol', 'investigate', 'search', 'inspect'].includes(this.mode)) {
      this.note('Вызов к лифту остался без ответа');
      return;
    }
    this.assign('investigate', liftPost);
    this.note('Патрульный уходит к лифту');
  }
  baySight(a: Point, b: Point) {
    if (!bayLine(a, b, this.quiet)) return false;
    if (!this.steamLeft || dist(a, b) < .75) return true;
    const y = crossing(a, b, 'x', steam.x);
    return y < steam.from || y > steam.to;
  }
  readonly cabinet: { openedAt?: number; collecting: boolean; empty: boolean } = {
    collecting: false, empty: false,
  };
  private updateCabinet() {
    if (this.cabinet.collecting && !this.route.length) {
      if (!this.inReceiving || !same(this.pos, spareCard) || this.hasCard || this.outcome) {
        this.cabinet.collecting = false;
      } else if (this.cabinet.openedAt === undefined) {
        this.cabinet.openedAt = this.time;
        this.facing = angle(this.pos, cardMount.p);
        this.effect = { kind: 'use', p: this.pos, q: cardMount.p, t: this.time };
        this.audio.push('terminal');
      } else if (this.time - this.cabinet.openedAt >= .68 * pace) {
        this.cabinet.collecting = false;
        this.hasCard = this.cabinet.empty = true;
        this.facing = angle(this.pos, cardMount.p);
        this.effect = { kind: 'use', p: this.pos, q: cardMount.p, t: this.time };
        this.respond('cabinet', 'accepted', '+ №09', 'Запасной пропуск №09 · Приложи к двери хранилища');
        this.audio.push('coin');
        this.record('Запасной пропуск №09');
      }
    }
  }
  get cabinetOpen() {
    return this.cabinet.openedAt === undefined ? 0 : Math.min(1, seconds(this.time - this.cabinet.openedAt) / .42);
  }
  collectSpare(paused = false) {
    if (!this.watch || !this.inReceiving || this.hasCard || this.transit) return;
    if (this.go(spareCard, paused)) this.cabinet.collecting = true;
  }
  private theftTarget?: Point;
  get preparingTheft() {
    return !!this.theftTarget;
  }
  get canOperateVault() {
    return this.hasCard && !this.doorLocked;
  }
  get canScanCard() {
    return this.canOperateVault && !this.open;
  }
  private get atReader() {
    return !this.guardInside && !this.pursuit && this.mode === 'patrol' &&
      this.patrolGuard.stop.activity === 'reader' && this.wait > 0 && same(this.guard, threshold);
  }
  // The guard briefly has the pass in hand while checking the door.
  get cardCheck() {
    if (
      !this.guardHasCard ||
      !this.caseProtected ||
      this.doorLocked ||
      this.doorVisit === 'inspected' ||
      (this.open && this.doorVisit !== 'scan') ||
      !this.atReader
    )
      return 0;
    const elapsed = this.patrolGuard.stop.wait - this.wait;
    return Math.max(0, Math.min(1, elapsed / 0.62, (1.45 - elapsed) / 0.4));
  }
  private behind(p: Point, reach: number) {
    if (
      !this.started ||
      this.ascending ||
      this.locked ||
      !this.warehouseControls ||
      this.transit ||
      this.hidden ||
      this.hasCard ||
      !!this.pursuit ||
      this.doorLocked ||
      this.mode === 'aim'
    )
      return false;
    return this.patrolGuard.canReachPass(this, p, reach);
  }
  get behindGuard() {
    return this.behind(this.pos, 1.45);
  }
  get canSteal() {
    return this.quiet && this.behindGuard && !this.cardCheck;
  }
  // Never pathfind to a moving actor. At most finish one unobstructed
  // approach step to the rear of a stationary guard.
  get theftStep() {
    if (!this.quiet || !this.wait || !this.behind(this.pos, 2.3) || this.behindGuard) return;
    const next = this.route[0];
    if (next && this.behind(next, 1.45) && this.wait > dist(this.pos, next) / this.walkSpeed) return next;
    if (this.wait <= 1 / this.walkSpeed) return;
    if (!same(round(this.pos), this.pos)) return;
    for (const d of dirs) {
      const q = pt(this.pos.x + d.x, this.pos.y + d.y);
      if (this.behind(q, 1.45) && passable(this, this.pos, q)) return q;
    }
  }
  get canPrepareTheft() {
    return this.quiet && (this.behindGuard || !!this.theftStep);
  }
  private stopForTheft() {
    this.stop();
    // Completing a half-step into the guard would turn a successful tap
    // into an immediate capture. Return along that same edge instead.
    const next = this.route[0];
    if (next && dist(next, this.guard) < 0.8) {
      this.route = [pt(next.x + Math.sign(this.pos.x - next.x), next.y + Math.sign(this.pos.y - next.y))];
    }
  }
  requestTheft() {
    if (this.preparingTheft) {
      this.stop();
      this.note('Кража отменена');
      return;
    }
    if (this.canSteal) {
      this.stealCard();
      return;
    }
    const step = this.theftStep;
    if (!step && !(this.quiet && this.behindGuard && this.cardCheck)) {
      // The guard can turn between touch-down and release.
      if (this.warehouseControls && !this.transit && this.route[0] && dist(this.route[0], this.guard) < 0.8)
        this.stopForTheft();
      this.note(this.quiet ? 'Подойди ближе со спины' : 'Подкрадись со спины в режиме «Тихо»', 'advice');
      return;
    }
    this.stopForTheft();
    if (step) this.route = [step];
    this.theftTarget = this.guard;
    this.msg = '';
  }
  private checkTheft() {
    if (!this.theftTarget) return;
    if (!same(this.guard, this.theftTarget) || !this.quiet || !this.behind(this.pos, 2.3)) {
      this.stop();
      this.note('Положение изменилось. Кража отменена');
    } else if (!this.route.length && !this.cardCheck) {
      this.theftTarget = undefined;
      this.stealCard();
    }
  }
  stealCard() {
    if (!this.canSteal) return false;
    this.stopForTheft();
    this.hasCard = true;
    this.effect = { kind: 'steal', p: this.pos, q: this.guard, t: this.time };
    if (!this.route.length) this.facing = angle(this.pos, this.guard);
    this.record('Кража карты');
    this.audio.push('coin');
    this.respond('ren', 'accepted', '+ №09',
      same(this.guard, threshold)
        ? 'Карта у тебя. Дождись, пока он отойдёт'
        : 'Карта у тебя. Приложи её к двери 09',
    );
    return true;
  }
  private alarmAt = 0;
  private alarmSource?: 'sensors' | 'pass';
  get passAlarm() {
    return this.alarmSource === 'pass';
  }
  get reportingMissingPass() {
    return this.passAlarm && this.time - this.alarmAt < 2 * pace;
  }
  get alarmTitle() {
    return this.passAlarm ? 'Пропал пропуск №09' : 'Тревога К-17';
  }
  get alarm() {
    return this.security === 'alarm';
  }
  get lockdownLeft() {
    return Math.max(0, 8 * pace - (this.time - this.alarmAt));
  }
  ductKnown = false;
  toolsEmpty = false;
  monitorOn = false;
  steamPrimed = false;
  boltsLeft = 1;
  get hatchThreats() {
    const watched = (bay: boolean, p: Point) => this.guards.some(npc =>
      npc.inside === bay && (dist(npc.pos, p) < 1.3 || npc.sees(this, p)));
    return { exit: this.guardingHatch || watched(false, fixed.service), duct: watched(true, duct.bay) };
  }
  get ductEnabled() {
    return !!this.watch && !this.delivery;
  }
  private discoverGrate() {
    if (!this.ductEnabled || this.ductKnown || !this.inReceiving) return;
    // The RF panel is one step away but outside the recess behind the stock.
    if (Math.abs(this.pos.x - duct.bay.x) <= .5 && dist(this.pos, duct.bay) <= 1) {
      this.ductKnown = true;
      this.note('За ящиками решётка в вентиляцию');
    }
  }
  inRelay = false;
  relayOrder?: RelayAction;
  wireCutAt = Infinity;
  get cutting() {
    return this.wireCutAt !== Infinity && this.time < this.wireCutAt;
  }
  get changingFloor() {
    return this.transit?.id === 'service' || this.transit?.id === 'duct';
  }
  // One continuous world-space height in both directions, including at the floor boundary.
  get descent() {
    if (!this.changingFloor) return this.inRelay ? 1 : 0;
    return this.transit?.up ? 1 - this.crossingProgress : this.crossingProgress;
  }
  get relayReveal() {
    return Math.min(1, this.descent * 3);
  }
  get ladderHeight() {
    const t = Math.min(1, Math.max(0, (this.descent - .1) / .84));
    // Ease into the first and last rungs without racing across the middle.
    return -relayDepth * t * (.52 + .48*t*(3 - 2*t));
  }
  inReceiving = false;
  returnedFromReceiving = false;
  crossingRequested = false;
  private crossedAt = -Infinity;
  doorDuration = 0;
  get doorProgress() {
    const elapsed = this.time - this.crossedAt;
    return elapsed + 1e-8 >= this.doorDuration ? 1 : elapsed / this.doorDuration;
  }
  get doorBlend() {
    return (1 - Math.cos(Math.PI * this.doorProgress)) / 2;
  }
  // Position along the step through the door, in the destination room's axes.
  get doorwayPosition() {
    const remaining = 1 - this.doorProgress;
    return remaining ? pt(this.pos.x, this.pos.y + stride * (this.inReceiving ? remaining : -remaining)) : this.pos;
  }
  // Only the warehouse side of the door is known to an alerted guard.
  private get hallTarget() {
    return this.inRelay ? fixed.service : this.inReceiving ? receivingDoor.hall : this.pos;
  }
  get thresholdWatched() {
    return (!this.guardInside && (dist(this.guard, receivingDoor.hall) < 1.25 || this.sees(receivingDoor.hall))) ||
      !!(this.watch && !this.watch.inside && this.watch.sees(this, receivingDoor.hall));
  }
  // Use exactly the same obstruction check for the reader and the crossing.
  get receivingBlocker() {
    if (this.watch?.blocksDoor()) return 'duty';
    if (this.linked) {
      const landing = this.guardInside ? receivingDoor.room : receivingDoor.hall;
      if (this.pursuit?.crossing || dist(this.guard, landing) < .75) return 'patrol';
    } else if (this.inReceiving && this.thresholdWatched) return 'watched';
  }
  get vaultOccupied() {
    return (!this.guardInside && Math.abs(this.guard.y - 2.5) < .48 && Math.abs(this.guard.x - 2) < .55) ||
      !!(this.next && crossing(this.guard, this.next, 'y', 2.5) === 2);
  }
  approachReceiving(paused = false) {
    if (
      !this.receiving ||
      !this.started ||
      this.locked ||
      this.inRelay ||
      this.transit ||
      this.ascending ||
      this.doorProgress < 1
    ) return;
    if (this.cargo && !this.delivery) {
      this.respond('10', 'denied', 'С кейсом нельзя', 'Оставь кейс на складе');
      return;
    }
    const door = this.inReceiving ? receivingDoor.room : receivingDoor.hall;
    if (this.go(door, paused)) this.crossingRequested = true;
  }
  private crossReceiving() {
    this.crossingRequested = false;
    const door = this.inReceiving ? receivingDoor.room : receivingDoor.hall;
    if (!same(this.pos, door) || (this.cargo && !this.delivery) || this.hidden || this.transit) return;
    if (this.watch && !this.inReceiving && !this.canEnterReceiving) {
      this.facing = pi;
      this.effect = { kind: 'use', p: this.pos, q: pt(6, .5), t: this.time };
      this.respond('10', 'denied', 'Нужен №10', 'Укради пропуск №10 у дежурного в голубом');
      return;
    }
    const blocker = this.receivingBlocker;
    if (blocker) {
      this.respond('10', 'blocked', 'Проход занят',
        blocker === 'duty' ? 'Дай дежурному пройти' : blocker === 'patrol' ? 'Патрульный перекрыл проход' :
        'Охранник у двери. Подожди и коснись снова');
      return;
    }
    if (this.linked) {
      // Only a pursuer who saw the actual crossing knows which way Ren went.
      if (this.guardInside === this.inReceiving && this.pursuit && this.inSight)
        this.pursuit.through = true;
      if (this.watch?.inside === this.inReceiving && this.watch.pursuit && this.watch.visible)
        this.watch.pursuit.through = true;
      this.detected = 0;
      this.watch!.suspicion = 0;
      this.watch!.visible = false;
    }
    this.doorDuration = stride / Math.min(doorWalkSpeed, this.walkSpeed);
    this.watch?.open(this.time, this.doorDuration);
    this.inReceiving = !this.inReceiving;
    this.pos = this.inReceiving ? receivingDoor.room : receivingDoor.hall;
    if (!this.inReceiving) this.returnedFromReceiving = true;
    this.facing = this.inReceiving ? Math.PI : 0;
    this.crossedAt = this.time;
    this.signal('10', 'accepted', this.inReceiving ? '№10 принят' : 'Выход');
    this.inSight = false;
    this.effect = undefined;
    this.msg = '';
  }
  get warehouseControls() {
    return !this.inReceiving && !this.inRelay && !this.changingFloor;
  }
  // A diagnostic suspends only the beams. The pass and the relay still work.
  get caseProtected() {
    return this.circuit === 'armed' && this.parcel.kind === 'home';
  }
  diagnosticLeft = 0;
  get diagnosticSeconds() {
    return Math.max(0, Math.ceil(seconds(this.diagnosticLeft) - 1e-8));
  }
  get canDiagnose() {
    // A routine badge check must not eat a terminal command en route.
    return this.circuit === 'armed' && (!this.open || this.doorVisit === 'scan');
  }
  get sensorsArmed() {
    return !this.delivery && this.security === 'armed' && !this.diagnosticLeft;
  }
  get readingDispatch() {
    return this.effect?.item === 'computer' && !this.route.length && this.near('computer');
  }
  get dispatchReport() {
    if (this.alarm) return 'Тревога · Лифт заблокирован';
    if (this.delivery) return 'Приёмка · Дверь 10';
    if (this.parcel.kind !== 'home') return 'Ячейка пуста';
    if (this.diagnosticLeft)
      return this.doorLocked ? 'Лазеры отключены · Дверь заблокирована' : 'Забери кейс до включения лазеров';
    if (this.open && this.circuit === 'armed') return 'Датчики отключены до закрытия №09';
    if (!this.sensorsArmed) return 'Датчики отключены';
    if (this.doorLocked) return 'Датчики активны · Дверь 09 заблокирована';
    return this.hasCard
      ? 'Датчики активны · Карта подходит к двери 09'
      : 'Датчики активны · Отключение по карте у двери 09';
  }
  barrelMovedAt = -Infinity;
  get barrel() {
    return this.barrelMovedAt === -Infinity ? fixed.service : barrelStop;
  }
  get canShiftBarrel() {
    return this.caseProtected && this.barrel === fixed.service;
  }
  get canService() {
    const routeOpen = this.ductEnabled && this.circuit === 'off' && this.parcel.kind === 'home';
    return this.barrel === barrelStop && (this.caseProtected || routeOpen);
  }
  cartRattleUntil = 0;
  get rattlePhase() {
    return this.cartRattle / cartBeat;
  }
  get cartRattle() {
    return Math.max(0, this.cartRattleUntil - this.time);
  }
  private shiftBarrel() {
    if (
      (!this.guardInside && dist(this.guard, barrelStop) < 0.94) ||
      (this.next && same(this.next, barrelStop)) ||
      (this.parcel.kind === 'floor' && same(this.parcel.p, barrelStop))
    ) {
      this.respond('barrel', 'blocked', 'Нет места', 'Бочку некуда сдвинуть');
      return false;
    }
    this.barrelMovedAt = this.time;
    const masked = this.muffled(fixed.service);
    const heard = !masked && this.noise(fixed.service, 4.65);
    this.respond('barrel', 'accepted', masked ? 'Шум заглушён' : heard ? 'Скрежет услышан' : 'Скрежет',
      masked
        ? 'Грохот платформы заглушил скрежет'
        : heard
        ? 'Охранник услышал скрежет'
        : 'Бочка со скрежетом сдвинулась',
    );
    return true;
  }
  private muffled(p: Point) {
    return this.cartRattle > 0 && dist(p, this.cart) <= 3.35 && dist(this.guard, this.cart) <= 4.5;
  }
  private checkSensors() {
    if (
      !this.warehouseControls ||
      !this.sensorsArmed ||
      Math.max(Math.abs(this.pos.x - fixed.case.x), Math.abs(this.pos.y - fixed.case.y)) > sensorRadius
    )
      return;
    this.raiseAlarm('sensors');
  }
  private raiseAlarm(source: 'sensors' | 'pass') {
    if (this.alarm) return;
    this.alarmSource = source;
    this.circuit = 'alarm';
    this.alarmAt = this.time;
    this.diagnosticLeft = 0;
    this.record(this.alarmTitle);
    this.audio.push('siren');
    if (!this.pursuit && this.mode !== 'aim') this.assign('respond', round(this.hallTarget));
    this.msg = '';
  }
  entryHintUntil = 0;
  private explainEntry() {
    this.respond('09', 'denied', this.doorLocked ? '№09 заблокирована' : !this.hasCard ? 'Нужен №09' : 'Закрыто',
      this.doorLocked ? 'Дверь 09 заблокирована. Путь через перила' :
      !this.hasCard ? 'Нужен пропуск №09. Без него — через перила' : 'Проход закрыт. Приложи карту №09',
    );
    this.entryHintUntil = this.time + 5;
  }
  get canDrop() {
    return (
      !this.departing && this.doorProgress === 1 && !this.crossingRequested && this.cargo && !this.hidden && !this.route.length && !this.outcome && !this.queued
    );
  }
  get caseAcrossRail() {
    const farSide = this.passageExit('rail', this.pos);
    return !!farSide && this.canPickUp && this.parcel.kind === 'floor' && same(this.parcel.p, farSide);
  }
  doorLocked = false;
  private hatchInspection = 0;
  private aimingBelow = false;
  get hatchOpen() {
    return this.barrel === barrelStop && this.transit?.id !== 'duct' && this.descent >= 1 / 3;
  }
  get checkingHatch() {
    return (
      this.mode === 'search' &&
      same(this.target, fixed.service) &&
      dist(this.guard, fixed.service) <= 1 &&
      this.hatchOpen
    );
  }
  // The beam reaches one cell down the duct before returning to the ladder.
  get flashlight() {
    if (this.aimingBelow && !this.warehouseControls) return this.target;
    if (this.mode !== 'sweep') return;
    const t = 1 - this.wait / sweepDuration;
    const travel = Math.min(1, 1 - Math.cos(2 * pi * t));
    return pt(relay.exit.x, relay.exit.y - travel);
  }
  get inBeam() {
    const light = this.flashlight;
    return !!light && this.hatchOpen && (this.changingFloor || (this.inRelay && dist(light, this.pos) <= beamRadius));
  }
  get guardingHatch() {
    return this.checkingHatch || this.searchingBelow;
  }
  get searchingBelow() {
    return this.mode === 'sweep' || (this.aimingBelow && !this.warehouseControls);
  }
  get approachingHatch() {
    return this.mode === 'investigate' && same(this.target, fixed.service);
  }
  private doorChanged = -1;
  private readonly shutterDelay = .08;
  private readonly shutterDuration = .42;
  get shutterTravel() {
    const t = Math.max(0, Math.min(1, (this.time - this.doorChanged - this.shutterDelay) / this.shutterDuration));
    return this.open ? t : 1 - t;
  }
  missingReported = false;
  private dispatchAlert = false;
  private readonly cartStartX = 3;
  cart = pt(this.cartStartX, 5);
  get cartMoved() {
    return this.cart.x !== this.cartStartX;
  }
  open = false;
  power = true;
  radioAt = 0;
  rangAt = -10;
  bolt?: { from: Point; to: Point; launched: number; lands: number };
  optic = false;
  ready = { blink: 0, magnet: 0 };
  fired?: { t: number; from: Point; to: Point };
  seen = 0;
  armor = false;
  get guard() { return this.patrolGuard.pos; }
  set guard(p: Point) { this.patrolGuard.pos = p; }
  get heading() { return this.patrolGuard.heading; }
  set heading(a: number) { this.patrolGuard.heading = a; }
  mode: Mode = 'patrol';
  get index() { return this.patrolGuard.step; }
  set index(i: number) { this.patrolGuard.step = i; }
  target = entrance.p;
  get wait() { return this.patrolGuard.wait; }
  set wait(t: number) { this.patrolGuard.wait = t; }
  next?: Point;
  get detected() { return this.patrolGuard.suspicion; }
  set detected(v: number) { this.patrolGuard.suspicion = v; }
  get inSight() { return this.patrolGuard.visible; }
  set inSight(v: boolean) { this.patrolGuard.visible = v; }
  private rackLead?: Point;
  private cloakUntil = 0;
  get chanceReady() {
    return this.extraChance || (this.cloakUntil === 0 && this.loadout.includes('chance'));
  }
  private useChance() {
    if (this.cloakUntil !== 0 || !this.loadout.includes('chance')) this.extraChance = false;
    this.cloakUntil = this.time + cloakDuration;
  }
  get cloakLeft() {
    return Math.max(0, this.cloakUntil - this.time);
  }
  shot = 0;
  aimDuration = 0;
  trail = [this.pos];
  shieldUntil = 0;
  used = new Set<string>();
  msg = '';
  until = 0;
  pulse?: { p: Point; r: number; t: number; inside: boolean };
  // An inaudible pulse still draws a ring, but cannot restart the guard's reaction.
  get heardAt() { return this.patrolGuard.heardAt; }
  get onRadio() {
    return this.mode === 'report' || this.checkingHatch || (this.mode === 'intercept' && this.wait > 0);
  }
  transit?: Crossing;
  get waitingInside() {
    return this.transit?.heldAt !== undefined;
  }
  get beforeVault() {
    return !!this.transit?.thrown && this.time < this.transit.t;
  }
  get crossingProgress() {
    const tr = this.transit;
    return tr ? Math.max(0, Math.min(1, ((tr.heldAt ?? this.time) - tr.t) / tr.duration)) : 0;
  }
  effect?: {
    item?: Item;
    p: Point;
    q: Point;
    t: number;
    badge?: '10';
    kind: 'use' | 'blink' | 'magnet' | 'cart' | 'drop' | 'steal' | 'scan';
  };
  audio: Sound[] = [];
  constructor(
    public loadout: Mod[] = [],
    public armored = false,
    setup: { receiving?: boolean; staffed?: boolean; cargoInBay?: boolean; capture?: boolean; radio?: boolean } = {},
  ) {
    this.armor = armored;
    this.receiving = setup.receiving ?? true;
    this.delivery = !!setup.cargoInBay;
    const staffed = this.receiving && (setup.staffed ?? true);
    this.capture = staffed && (setup.capture ?? true);
    this.linked = this.capture && (setup.radio ?? true);
    if (staffed) {
      this.watch = new ReceivingWatch();
      this.heading = angle(this.guard, this.watch.pos);
      this.wait = talkDuration;
    }
    if (this.delivery) {
      this.circuit = 'off';
      this.parcel = { kind: 'floor', p: receivingCase, receiving: true };
    }
  }
  startBayPractice() {
    if (this.started || !this.watch) return;
    this.started = this.inReceiving = true;
    this.hasTen = true;
    this.pos = receivingDoor.room;
    this.facing = pi;
    this.wait = 0;
    this.watch.startInside();
  }
  startDescentPractice() {
    if (this.started || !this.watch) return;
    this.started = true;
    this.pos = fixed.service;
    this.trail = [this.pos];
    this.facing = -pi / 2;
    this.barrelMovedAt = -1;
    this.wait = 0;
    this.watch.startInside();
  }
  startVentPractice() {
    if (this.started || !this.ductEnabled) return;
    this.started = this.inRelay = this.ductKnown = true;
    this.pos = relay.exit;
    this.facing = pi;
    this.barrelMovedAt = -1;
    this.wait = 0;
    this.watch!.startInside();
  }
  response?: ObjectResponse;
  private signal(target: ObjectResponse['target'], state: ObjectResponse['state'], caption: string) {
    this.response = { target, state, caption, time: this.time, inside: this.inReceiving };
  }
  respond(target: ObjectResponse['target'], state: ObjectResponse['state'], caption: string, text = caption) {
    this.signal(target, state, caption);
    this.note(text, 'scene');
  }
  messageKind: MessageKind = 'feedback';
  briefMessage = '';
  note(text: string, kind: MessageKind = 'feedback', brief = text) {
    this.messageKind = kind;
    this.briefMessage = brief;
    this.msg = text;
    this.until = this.time + 2.35;
  }
  record(text: string) {
    this.used.add(text);
  }
  at(id: Item) {
    if (id === 'case') {
      const state = this.parcel;
      if (state.kind === 'floor') return state.p;
      if (state.kind === 'guard') return this.guard;
      if (state.kind === 'ren') return this.pos;
      if (state.kind === 'flight') return state.to;
    }
    if (id === 'rail' && this.inReceiving) return receivingRail;
    if (id === 'barrel') return this.barrel;
    return id === 'cart' ? this.cart : fixed[id];
  }
  private floorCase(p: Point, receiving = this.inReceiving): CaseState {
    return receiving ? { kind: 'floor', p, receiving: true } : { kind: 'floor', p };
  }
  dropCase() {
    if (!this.canDrop) return false;
    this.parcel = this.floorCase(this.pos);
    this.effect = { item: 'case', p: this.pos, q: this.pos, t: this.time, kind: 'drop' };
    this.focus = undefined;
    this.record('Оставил кейс');
    this.audio.push('step');
    this.note('Кейс на полу. Коснись К-17, чтобы забрать', 'feedback', 'Кейс на полу');
    return true;
  }
  passageNoise(id: Passage) {
    return id === 'rail' ? (this.cargo ? caseImpact : this.quiet ? 1.8 : 4.25) : this.cargo ? 2.8 : 0;
  }
  private ride = 1;
  // The trip is outside mission time. Keep Ren and the cargo on the deck
  // until the lower stop, then let the result screen consume the win.
  departing = false;
  private settling = 0;
  get movingLift() {
    return this.ascending || (this.departing && this.ride > 0);
  }
  get locked() {
    return this.departing || !!this.outcome;
  }
  get animationTime() {
    return this.time + (this.departing ? 1 : -1) * this.rideRemaining;
  }
  get rideTime() {
    return this.arrival * rideDuration;
  }
  get rideRemaining() {
    return rideDuration - this.rideTime;
  }
  boardLift() {
    this.started = true;
    this.ride = 0;
  }
  get arrival() {
    return this.started ? this.ride : 0;
  }
  get ascending() {
    return this.started && !this.departing && this.ride < 1;
  }
  get platformHeight() {
    if (this.arrival === 1) return 0;
    const t = Math.min(1, this.arrival / 0.91);
    const settle = Math.max(0, (this.arrival - 0.91) / 0.09);
    return -liftDrop * (1 - t * t * (3 - 2 * t)) + 0.036 * Math.sin(Math.PI * settle);
  }
  get busy() {
    return (
      this.wait > 0 &&
      (this.mode === 'inspect' ||
        this.mode === 'recover' ||
        this.mode === 'returnCase' ||
        this.mode === 'intercept' ||
        (this.mode === 'patrol' && !!this.patrolGuard.stop.busy))
    );
  }
  get range() { return this.patrolGuard.rangeFor(this); }
  get spread() { return this.patrolGuard.spreadFor(this); }
  get checkingRack() {
    return (
      this.mode === 'patrol' &&
      this.patrolGuard.stop === entrance &&
      this.time < 1.65 &&
      this.wait > 0 &&
      same(this.guard, entrance.p)
    );
  }
  get status() { return this.guardStatus(true); }
  guardStatus(advice: boolean) {
    if (this.pursuit) return this.pursuit.lost ? 'Проверяет след' : 'Преследует Рэна';
    if (this.watch?.talking) return 'Разговаривают';
    if (this.alarm && this.mode !== 'aim') return this.alarmTitle + ' · Лифт заблокирован';
    if (this.checkingHatch) return this.doorLocked ? 'Снова проверяет люк' : advice ? 'Нашёл люк. Уйди от лестницы' : 'Нашёл люк';
    if (this.mode === 'sweep') return this.inBeam ? advice ? 'Уйди от лестницы к кабелю' : 'Рэн в луче фонаря' : 'Проверяет лаз фонарём';
    if (this.approachingHatch && !this.warehouseControls) return 'Идёт к люку';
    if (this.checkingRack) return 'Проверяет стеллаж';
    if (this.mode === 'recover') return this.wait ? 'Поднимает К-17' : 'Заметил К-17';
    if (this.mode === 'returnCase') return 'Возвращает К-17';
    if (this.mode === 'checkExit') return this.wait ? 'Ждёт у выхода из лаза' : 'Обходит стеллаж';
    if (this.mode === 'checkDoor') return this.wait ? 'Осматривает хранилище' : 'Заметил открытую дверь';
    if (this.mode === 'seal') return 'Закрывает дверь';
    if (this.mode === 'aim') return 'На прицеле';
    if (this.mode === 'report') return 'Докладывает по рации';
    if (this.mode === 'search') return 'Проверяет место шума';
    if (this.divertingPatrol) return this.mode === 'inspect' ? 'Проверяет отгрузку' : 'Идёт к лифту за грузом';
    if (this.mode === 'inspect') return 'Осматривает платформу';
    if (this.mode === 'investigate' && this.cloakLeft) return 'Ищет Рэна';
    if (this.mode === 'investigate')
      return same(this.target, this.cart) ? 'Идёт к платформе' : 'Идёт на звук';
    if (this.mode === 'intercept')
      return this.wait > 0
        ? this.dispatchAlert
          ? 'Получил сигнал К-17'
          : 'Заметил пропажу'
        : 'Спешит к лифту';
    if (this.mode === 'watchLift') return 'Охраняет лифт';
    if (this.mode === 'repair')
      return dist(this.guard, fixed.light) <= 1.01 ? 'Включает свет' : 'Идёт к щитку';
    return this.wait > 0 ? (this.patrolGuard.stop.title ?? 'Патрулирует') : 'Патрулирует';
  }
  guardLine(guard: Guard, p: Point, sight: boolean, ignore?: Point) {
    if (guard.inside) return sight ? this.baySight(guard.pos, p) : bayLine(guard.pos, p, true);
    return ray(this, guard.pos, p, ignore, sight);
  }
  guardReach(guard: Guard, p: Point) {
    const blocked = (guard.inside ? receivingLayout : hall).crossesRail(guard.pos, p);
    return !blocked && guard.line(this, p, false);
  }
  seesInBay(p: Point) {
    return this.guardInside && this.patrolGuard.sees(this, p);
  }
  sees(p: Point, ignoreCart = false, player = true) {
    return !this.guardInside && this.patrolGuard.sees(this, p, player, ignoreCart ? this.cart : undefined);
  }
  coveredByCart(p: Point) {
    return this.sees(p, true) && !this.sees(p);
  }
  get canDuckOutOfSight() {
    return this.danger && !this.quiet && !ray(this, this.guard, this.pos);
  }
  get danger() {
    return this.inSight && !this.hidden && !this.outcome;
  }
  private get walkSpeed() {
    return (this.inRelay || this.quiet ? 1.94 : 3.35) * (this.cargo ? 0.82 : 1);
  }
  get recognitionTime() { return this.patrolGuard.recognitionTime(this); }
  near(id: Item, p = this.pos) {
    if (!this.canInteract(id)) return false;
    if (this.inReceiving) {
      if (id === 'rail') return !!this.passageExit('rail', p);
      const q = this.at('case');
      return this.canPickUp && dist(p, q) <= 1.01 && receivingStep(p, q);
    }
    if (id === 'barrel') return this.canShiftBarrel && !same(p, barrelStop) && dist(p, this.barrel) === 1;
    if (id === 'service') return this.canService && same(p, fixed.service);
    if (id === 'case') {
      const q = this.at(id);
      return this.canPickUp && dist(p, q) <= 1.01 && !wall(this, p, q) && !hall.crossesRail(p, q);
    }
    if (id === 'tunnel' || id === 'rail') return !!otherSide(id, p);
    if (id === 'lift') return p.x >= 6 && p.y >= 6;
    if (id === 'door') return !this.doorLocked && p.x === 2 && (p.y === 2 || p.y === 3);
    return dist(p, this.at(id)) <= 1.01;
  }
  action(id: Item) {
    switch (id) {
      case 'barrel':
        return 'Сдвинуть бочку';
      case 'service':
        return 'Спуститься';
      case 'tunnel':
        return this.cargo ? 'Протолкнуть кейс' : 'Проползти';
      case 'rail':
        return this.cargo ? 'Перебросить кейс' : this.caseAcrossRail ? 'Прыгнуть за К-17' : 'Перемахнуть';
      case 'case':
        return 'Забрать кейс';
      case 'door':
        return this.open ? 'Закрыть дверь' : this.canScanCard ? 'Приложить карту' : 'Нужен пропуск №09';
      case 'lift':
        return this.cargo ? 'Уехать' : 'Вызвать звонком';
      case 'radio':
        return this.radioAt ? 'Отменить таймер' : 'Завести на 4 с';
      case 'locker':
        return this.hidden ? 'Выйти из шкафа' : 'Спрятаться';
      case 'light':
        return this.power ? 'Погасить свет' : 'Включить свет';
      case 'computer':
        return this.canDiagnose ? 'Диагностика · 8 с' : 'Открыть накладную';
      case 'cart':
        return 'Толкнуть';
    }
  }
  // No automatic prompt for the barrel. The scuffs are the only clue.
  get available() {
    return items.filter((id) => id !== 'barrel' && !(id === 'case' && this.cargo) && this.near(id));
  }
  // Complete only a step that actually started. A paused plan is still editable.
  private prefix(append: boolean) {
    if (append) return this.route;
    if (this.transit) return this.route.slice(0, 1);
    return Number.isInteger(this.pos.x) && Number.isInteger(this.pos.y) ? [] : this.route.slice(0, 1);
  }
  private leaveLocker(paused: boolean) {
    this.leavingLocker = paused;
    if (paused) return;
    this.hidden = false;
    this.effect = { item: 'locker', kind: 'use', p: this.pos, q: fixed.locker, t: this.time };
    this.audio.push('power');
    this.msg = '';
  }
  private changeFloor(bay = false) {
    const to = bay ? (this.inRelay ? duct.bay : relay.duct) : relay.exit;
    this.transit = {
      id: bay ? 'duct' : 'service', up: this.inRelay, from: this.pos, to,
      t: this.time, duration: 2.45 * pace,
    };
    this.route = [to];
    this.facing = -pi / 2;
    this.focus = this.effect = undefined;
    this.optic = false;
    this.audio.push('vent');
  }
  private relayStop(action: RelayAction) {
    return action === 'duct' && this.inReceiving ? duct.bay : relay[action];
  }
  operateRelay(action: RelayAction, paused = false) {
    if (action === 'duct' && (!this.ductEnabled || this.cargo)) return;
    if (action === 'wires' && this.circuit !== 'armed') return;
    const returning = action === 'duct' && this.inReceiving && this.ductKnown;
    if ((!this.inRelay && !returning) || this.transit || this.doorProgress < 1) return;
    if (!this.go(this.relayStop(action), paused)) return;
    // A concealed drum makes noise. Walking to that ladder alone is safe.
    if (action === 'exit' && this.barrel === fixed.service && !same(this.pos, relay.exit)) return;
    this.relayOrder = action;
  }
  private relayArrival() {
    const order = this.relayOrder!;
    this.relayOrder = undefined;
    if (!same(this.pos, this.relayStop(order))) return;
    if (order === 'duct') {
      if (this.inReceiving && (this.inSight || this.watch?.visible || this.localChase)) {
        this.note('Сначала скройся от охраны', 'feedback', 'Рэн на виду');
        return;
      }
      this.changeFloor(true);
    } else if (order === 'exit') {
      // The drum must physically move before the hatch can swing up.
      if (this.barrel === fixed.service) {
        if (this.shiftBarrel()) this.audio.push('scrape');
        return;
      }
      this.changeFloor();
    } else if (order !== 'wires') {
      this.facing = -pi / 2;
      this.effect = { kind: 'use', item: 'service', p: this.pos, q: this.pos, t: this.time };
      if (order === 'tools') {
        if (this.toolsEmpty) return this.note('Ящик пуст');
        this.toolsEmpty = true;
        this.boltsLeft++;
        this.audio.push('coin');
        this.record('Запасная гайка');
        this.note('Найдена гайка · С собой ' + this.boltsLeft);
      } else if (order === 'monitor') {
        this.monitorOn = true;
        this.audio.push('terminal');
        this.record('Монитор люков B1');
        this.note('Красный огонь у лестницы — рядом охрана');
      } else {
        if (this.machineDelay('purge')) return this.note('Подача пара восстанавливается');
        this.steamPrimed = !this.steamPrimed;
        this.audio.push('vent');
        this.record('Вентиль продувки');
        this.note(this.steamPrimed ? 'Пар пойдёт при выходе в приёмку' : 'Подача пара отменена');
      }
    } else if (this.circuit === 'armed') {
      this.facing = angle(this.pos, duct.panel);
      this.effect = { kind: 'use', item: 'service', p: this.pos, q: this.pos, t: this.time };
      this.wireCutAt = this.time + .55 * pace;
    }
  }
  private finishCut() {
    if (this.time < this.wireCutAt || this.circuit !== 'armed') return;
    this.circuit = 'off';
    this.diagnosticLeft = 0;
    this.record('Перерезано питание К-17');
    this.audio.push('power');
    this.note('Лазеры К-17 отключены');
  }
  stop() {
    this.machineOrder = undefined;
    this.cabinet.collecting = false;
    this.crossingRequested = false;
    if (this.changingFloor || this.cutting) return;
    this.theftTarget = undefined;
    this.relayOrder = undefined;
    if (this.beforeVault) {
      this.transit = undefined;
      this.route = [];
      this.note('Рэн остался у перил');
    }
    this.leavingLocker = false;
    this.route = this.prefix(false);
    this.focus = undefined;
    this.queued = undefined;
  }
  private walkRoute(from: Point, to: Point) {
    if (this.inRelay) return ventilation.route(from, to);
    if (!this.inReceiving) return path(this, from, to);
    if (!this.receivingControls) return findPath(from, to, (_, p) => receivingFloor(p));
    return receivingLayout.route(from, to);
  }
  go(to: Point, paused = false) {
    if (this.locked || this.changingFloor || this.cutting) return false;
    if (this.waitingInside && (!clear(this, to) || !this.exitTowards(to))) return false;
    if (this.hidden) {
      this.leaveLocker(paused);
      // A tap on the backdrop or on scenery still brings Ren out.
      if (!clear(this, to)) return true;
    }
    const keep = this.prefix(paused);
    const from = keep.at(-1) ?? this.pos;
    const steps = this.walkRoute(from, to);
    if (!steps) {
      if (
        this.warehouseControls &&
        !this.open &&
        vault(to) !== vault(this.pos) &&
        (clear(this, to) || same(to, fixed.case))
      )
        this.explainEntry();
      else this.note('Здесь нет прохода');
      return false;
    }
    // A turn back along the same edge can begin immediately, even mid-step.
    const reverse = !this.transit && !paused && keep.length && steps.length && dist(this.pos, steps[0]) < 1;
    this.crossingRequested = false;
    this.machineOrder = undefined;
    this.cabinet.collecting = false;
    this.route = reverse ? steps : [...keep, ...steps];
    this.theftTarget = undefined;
    this.relayOrder = undefined;
    this.entryHintUntil = 0;
    this.queued = undefined;
    this.focus = undefined;
    this.msg = '';
    return true;
  }
  canRoll(dir: number) {
    const x = this.cart.x + dir;
    return (
      dir === 1 &&
      x <= 5 &&
      !(this.parcel.kind === 'floor' && !this.caseInReceiving && same(this.parcel.p, pt(x, 5)))
    );
  }
  private pushDirection(from: Point, requested = 0) {
    const dir = requested || 1;
    const x = this.cart.x + dir;
    return this.canRoll(dir) && !same(from, pt(x, 5)) ? dir : 0;
  }
  private canUseFrom(id: Item, from: Point, requested: number) {
    return this.near(id, from) && (id !== 'cart' || !!this.pushDirection(from, requested));
  }
  approach(id: Item, append = false, requested = 0) {
    this.machineOrder = undefined;
    this.cabinet.collecting = false;
    if (
      !this.canInteract(id) ||
      this.locked ||
      (id === 'barrel' && !this.canShiftBarrel) ||
      (id === 'service' && !this.canService)
    )
      return false;
    const keep = this.prefix(append);
    const from = keep.at(-1) ?? this.pos;
    let best: Point[] | undefined;
    const layout = this.inReceiving ? receivingLayout : hall;
    for (const p of layout.tiles) {
      if (!this.canUseFrom(id, p, requested)) continue;
      const steps = this.walkRoute(from, p);
      if (steps && (!best || steps.length < best.length)) best = steps;
    }
    if (!best) {
      if (!this.route.length && !this.queued) this.focus = id;
      if (id === 'cart') this.respond('cart', 'blocked', 'Путь занят');
      else if (id === 'case' && this.queued?.id === 'rail' && this.parcel.kind === 'home')
        this.note('Коснись кейса после прыжка', 'advice');
      else this.explainEntry();
      return false;
    }
    this.route = [...keep, ...best];
    this.focus = id;
    this.queued = undefined;
    this.msg = '';
    return true;
  }
  private switched(id: Item) {
    return id === 'light'
      ? this.power
      : id === 'door'
      ? this.open
      : id === 'radio'
      ? !!this.radioAt
      : id === 'lift'
      ? this.cargo
      : false;
  }
  interact(id: Item, paused = false, requested: -1 | 0 | 1 = 0) {
    if (
      !this.canInteract(id) ||
      this.locked ||
      (id === 'barrel' && !this.canShiftBarrel) ||
      (id === 'service' && !this.canService) ||
      (id === 'case' && !this.canPickUp)
    )
      return;
    if (id === 'cart') {
      if (requested < 0) return;
      if (!this.canRoll(1)) {
        this.respond('cart', 'blocked', this.cart.x >= 5 ? 'Конец рельса' : 'Путь занят');
        return;
      }
    }
    this.machineOrder = undefined;
    this.relayOrder = undefined;
    this.crossingRequested = false;
    if (id === 'door' && !this.canOperateVault) {
      this.explainEntry();
      return;
    }
    if (id === 'computer' && this.diagnosticLeft) {
      this.note('Диагностика уже идёт');
      return;
    }
    if (id === 'case' && this.caseAcrossRail && !this.route.length) id = 'rail';
    if (this.waitingInside) {
      if (!this.exitTowards(this.at(id))) return;
    }
    if (this.transit?.id === id) return;
    this.theftTarget = undefined;
    if (this.hidden) {
      this.leaveLocker(paused);
      if (id === 'locker') return;
    }
    // Keep an existing plan if it already takes Ren to the item.
    if (
      !this.canUseFrom(id, this.route.at(-1) ?? this.pos, requested) &&
      !this.approach(id, paused, requested)
    )
      return;
    this.focus = id;
    this.msg = '';
    this.entryHintUntil = 0;
    const dir = id === 'cart' ? this.pushDirection(this.route.at(-1) ?? this.pos, requested) : 0;
    this.queued = {
      id,
      state: this.switched(id),
      dir,
      label: this.action(id) + (dir ? ' ↘' : ''),
    };
    if (!paused && !this.ascending && !this.route.length) this.onArrival();
  }
  private onArrival() {
    const order = this.queued;
    this.queued = undefined;
    if (!order) return;
    // A timer may have fired or a guard may have restored power en route.
    if (this.switched(order.id) !== order.state) {
      this.note('Состояние изменилось. Выбери действие заново', 'feedback', 'Состояние изменилось');
      return;
    }
    this.use(order.id, false, order.dir);
  }
  assign(mode: Mode, goal: Point, wait = 0) {
    this.hatchInspection = 0;
    this.aimingBelow = mode === 'aim' && this.mode === 'sweep';
    this.mode = mode;
    this.target = goal;
    this.wait = wait;
  }
  soundBlocked(npc: Guard, p: Point) {
    return npc.inside ? !bayLine(npc.pos, p) : wall(this, p, npc.pos);
  }
  noise(p: Point, r: number, inside = false) {
    this.pulse = { p, r, t: this.time, inside };
    if (this.alarm || !r) return false;
    // Send the nearest available listener. Two guards investigating the same
    // tile would stack directly on top of each other and abandon both posts.
    const listeners = [...this.guards].sort((a, b) => dist(a.pos, p) - dist(b.pos, p));
    return listeners.some(npc => npc.hear(this, p, r, inside));
  }
  activate(mod: Mod) {
    if (
      (!this.warehouseControls && !this.receivingControls) ||
      this.locked ||
      this.ascending ||
      mod === 'chance' ||
      !this.loadout.includes(mod)
    )
      return false;
    if (mod === 'optic') {
      this.optic = !this.optic;
      if (this.optic) this.record('Оптика');
      return true;
    }
    return !this.hidden && !this.route.length && this.ready[mod] <= this.time;
  }
  get canThrow() {
    return (
      this.warehouseControls &&
      this.started &&
      !this.ascending &&
      !this.locked &&
      !this.hidden &&
      !this.route.length &&
      this.boltsLeft > 0 && (!this.bolt || this.time >= this.bolt.lands)
    );
  }
  canThrowTo(p: Point) {
    return (
      this.canThrow &&
      clear(this, p) &&
      !same(this.pos, p) &&
      dist(this.pos, p) <= 4.5 &&
      ray(this, this.pos, p)
    );
  }
  throwBolt(p: Point) {
    if (!this.canThrowTo(p)) {
      this.note('Бросай на свободный пол в прямой видимости', 'feedback', 'Сюда нельзя бросить');
      return false;
    }
    this.theftTarget = undefined;
    this.boltsLeft--;
    this.bolt = {
      from: this.pos,
      to: p,
      launched: this.time,
      lands: this.time + 0.32 + 0.1 * dist(this.pos, p),
    };
    this.facing = angle(this.pos, p);
    this.focus = undefined;
    this.msg = '';
    this.record('Бросок гайки');
    return true;
  }
  canBlink(p: Point) {
    if (this.inReceiving) {
      const d = dist(p, this.pos);
      return this.receivingControls && receivingFloor(p) && d > 0 && d <= 3.25 && receivingRay(this.pos, p);
    }
    return (
      clear(this, p) &&
      dist(p, this.pos) > 0 &&
      dist(p, this.pos) <= 3.25 &&
      (this.guardInside || dist(this.guard, p) > 0.72) &&
      ray(this, this.pos, p)
    );
  }
  blink(p: Point) {
    if (!this.activate('blink') || !this.canBlink(p)) {
      this.note('Выбери подсвеченное место в прямой видимости', 'feedback', 'Точка недоступна');
      return false;
    }
    this.theftTarget = undefined;
    this.effect = { p: this.pos, q: p, t: this.time, kind: 'blink' };
    this.facing = angle(this.pos, p);
    this.pos = p;
    if (!this.inReceiving) this.trail.push(p);
    this.ready.blink = this.time + 5;
    this.audio.push('vent');
    this.record('Скачок');
    this.msg = '';
    this.discoverGrate();
    this.checkSensors();
    return true;
  }
  magnetic(id: Item) {
    if (this.inReceiving) {
      const target = this.at('case');
      return this.delivery && id === 'case' && this.canPickUp &&
        dist(this.pos, target) <= 3.3 && receivingRay(this.pos, target);
    }
    if (id === 'cart' && !this.canRoll(Math.sign(this.pos.x - this.cart.x))) return false;
    if (id === 'door' && (!this.canOperateVault || !this.open)) return false;
    const p = this.at(id);
    // The powered cradle is just within reach from the far rail. A loose
    // case still needs to be within the ordinary pickup radius.
    const reach = id === 'case' && this.parcel.kind === 'home' ? 4.5 : 3.3;
    return (
      ((id === 'case' && this.canPickUp) || id === 'cart' || id === 'door') &&
      dist(this.pos, p) <= reach &&
      ray(this, this.pos, p, id === 'door' ? undefined : p)
    );
  }
  use(id: Item, magnet = false, dir = 0) {
    if (
      !this.canInteract(id) ||
      this.ascending ||
      this.locked ||
      this.route.length ||
      (this.hidden && id !== 'locker') ||
      (id === 'case' && !this.canPickUp)
    )
      return false;
    if (id === 'door' && !this.canOperateVault) {
      this.explainEntry();
      return false;
    }
    const p = this.at(id);
    if (magnet && id === 'cart' && this.pos.x <= p.x) {
      this.respond('cart', 'blocked', 'Только вправо');
      return false;
    }
    if (magnet ? !this.activate('magnet') || !this.magnetic(id) : !this.near(id)) {
      this.note(magnet ? 'Магнит не достаёт или мешает стена' : 'Подойди ближе', 'feedback', magnet ? 'Магнит не достаёт или мешает стена' : 'Слишком далеко');
      return false;
    }
    this.msg = '';
    if (id === 'service') {
      this.changeFloor();
      return true;
    }
    const scan = id === 'door' && !magnet && this.canScanCard;
    let sound: Sound = 'power';
    if (id === 'rail' || id === 'tunnel') {
      const to = this.passageExit(id, this.pos)!;
      if (this.blocked(to) && id === 'rail') {
        this.note('Выход перекрыт охранником');
        return false;
      }
      const thrown = id === 'rail' && this.cargo;
      const loaded = this.cargo;
      if (thrown) {
        this.parcel = {
          kind: 'flight', from: this.pos, to, start: this.time, lands: this.time + 0.78,
          ...(this.inReceiving ? { receiving: true } : {}),
        };
        this.record('Бросок К-17');
      }
      this.transit = {
        id,
        from: this.pos,
        to,
        thrown,
        t: this.time + (thrown ? 1.45 : 0),
        duration: id === 'rail' ? 0.82 : loaded ? 3.2 : 1.55,
      };
      this.route = [to];
      this.facing = angle(this.pos, to);
      this.audio.push('step');
      this.focus = undefined;
      this.record(names[id]);
      return true;
    }
    if (id === 'barrel') {
      if (!this.shiftBarrel()) return false;
      sound = 'scrape';
    } else if (id === 'cart') {
      const x = p.x + (magnet ? Math.sign(this.pos.x - p.x) : Math.sign(dir));
      const dest = pt(x, 5);
      if (
        !this.canRoll(x - p.x) ||
        dist(this.pos, dest) < 0.85 ||
        (!this.guardInside && dist(this.guard, dest) < 1) ||
        (this.next && same(this.next, dest))
      ) {
        this.respond('cart', 'blocked', 'Путь занят', 'Платформа упирается. Освободи рельс');
        return false;
      }
      this.cart = dest;
      this.effect = { item: id, p, q: dest, t: this.time, kind: 'cart' };
      this.cartRattleUntil = this.time + (magnet ? 0 : rattleDuration);
      const heard = this.noise(dest, magnet ? 2.25 : 4);
      if (this.mode !== 'aim')
        this.note(
          !magnet
            ? 'Грохот заглушает шаги и скрежет рядом'
            : heard
            ? 'Охранник услышал удар'
            : 'Присядь за платформой',
          !magnet ? 'scene' : !heard ? 'advice' : 'feedback',
        );
      sound = 'cart';
    } else if (id === 'case') {
      this.checkSensors();
      this.parcel = { kind: 'ren' };
      sound = 'coin';
      if (!this.alarm)
        this.note(
          this.diagnosticLeft ? 'Кейс у тебя. Скоро охрана узнает о пропаже' : 'Кейс у тебя. Вернись в лифт',
          'feedback', this.diagnosticLeft ? 'Кейс у тебя. Скоро охрана узнает о пропаже' : 'Кейс у тебя',
        );
    } else if (id === 'door') {
      if (this.vaultOccupied) {
        this.respond('09', 'blocked', 'Проход занят', 'В проёме охранник');
        return false;
      }
      if (scan) {
        this.diagnosticLeft = 0;
        this.record('Пропуск №09');
        if (!this.alarm) this.note(this.circuit === 'off' ? 'Дверь открыта' : 'Лазеры погашены до закрытия двери', 'scene');
      }
      this.signal('09', 'accepted', scan ? '№09 принят' : 'Закрыто');
      this.setVaultDoor(scan);
      if (!scan) this.noise(threshold, magnet ? 1.5 : 2.4);
    } else if (id === 'locker') {
      if (!this.hidden && (this.mode === 'aim' || (this.capture && this.watch?.visible) || (!this.cloakLeft && this.sees(this.pos)))) {
        this.respond('locker', 'denied', 'Рэн на виду', 'Охранник видит тебя');
        return false;
      }
      this.hidden = !this.hidden;
      this.detected = 0;
    } else if (id === 'radio') {
      this.radioAt = this.radioAt ? 0 : this.time + 3;
      this.respond('radio', 'accepted', this.radioAt ? '' : 'Отменено', this.radioAt ? 'Музыка через 4 с. Уходи от радио' : 'Таймер отменён');
    } else if (id === 'computer') {
      if (this.diagnosticLeft) return false;
      if (this.canDiagnose) {
        this.diagnosticLeft = diagnosticDuration;
        this.note('Лазеры отключены на 8 с', 'terminal');
      }
      sound = 'terminal';
    } else if (id === 'light') {
      this.power = !this.power;
      this.respond('light', 'accepted', this.power ? 'Свет включён' : 'Свет погашен',
        this.power
          ? 'Свет включён'
          : this.mode === 'aim' || this.mode === 'report' || this.mode === 'returnCase'
          ? 'Свет погашен'
          : 'Свет погашен. Охранник идёт к щитку',
      );
      if (!this.power && !this.pursuit && this.mode !== 'aim' && this.mode !== 'report' && this.mode !== 'returnCase')
        this.assign('repair', pt(7, 1), 1.2);
      if (this.power && this.mode === 'repair') this.resume();
    } else if (this.cargo) {
      if (this.mode === 'aim' || this.detected > 0 || (this.capture && (this.watch?.visible || this.localChase))) {
        this.note('Сначала уйди из поля зрения', 'feedback', 'Рэн на виду');
        return false;
      }
      if (this.alarm) {
        this.note(this.alarmTitle + '. Лифт заблокирован');
        return false;
      }
      this.departing = true;
      this.optic = false;
      this.msg = '';
      this.inSight = false;
    } else {
      const heard = this.noise(pt(6, 6), 10);
      sound = 'radio';
      this.note(heard ? 'Охранник идёт проверять лифт' : 'Звонок остался без ответа');
    }
    if (magnet) this.ready.magnet = this.time + 4;
    if (this.departing) this.effect = undefined;
    else if (id !== 'cart')
      this.effect = {
        item: id,
        p: this.pos,
        q: p,
        t: this.time,
        kind: scan ? 'scan' : magnet ? 'magnet' : 'use',
      };
    if (!this.departing) this.facing = angle(this.pos, p);
    this.audio.push(sound);
    this.focus = undefined;
    if (id === 'computer' && this.diagnosticLeft) this.record('Диагностика К-17');
    else this.record((magnet ? 'Магнит · ' : '') + names[id]);
    return true;
  }
  resume() {
    if (this.parcel.kind === 'guard') this.assign('returnCase', this.delivery ? receivingDoor.hall : pedestal);
    else if (!this.power) this.assign('repair', pt(7, 1));
    else this.assign('patrol', this.patrolGuard.stop.p);
  }
  // Infer the other exit from the last visible approach. Ren may still
  // stop, double back or take a different route behind cover.
  private observedRackExit() {
    // Ignore a fleeting glimpse. A sustained suspicion is enough to check
    // the opening, even if it wasn't enough to identify Ren.
    if (this.detected < 0.4 || this.searchingBelow) return;
    if (this.transit?.id === 'tunnel') return this.crossingProgress < 0.5 ? this.transit.to : undefined;
    for (const entrance of passages.tunnel) {
      if (dist(this.pos, entrance) <= 1 && Math.cos(angle(this.pos, entrance) - this.facing) > 0.8)
        return otherSide('tunnel', entrance);
    }
  }
  private notifyPartner(sender: boolean, room: boolean, point: Point) {
    if (!this.linked || this.call) return;
    const radio = room !== (sender ? this.guardInside : this.watch!.inside);
    if (radio && this.radioCut) {
      this.note('Нет связи · Напарник не получил вызов');
      return;
    }
    this.call = { sender, room, point, radio, at: this.time + (radio ? .75 * pace : 0) };
  }
  private deliverCall() {
    const call = this.call;
    if (!call || this.time < call.at || (!call.sender && this.watch!.crossing)) return;
    this.call = undefined;
    const partner = call.sender ? this.patrolGuard : this.watch!;
    if (partner.pursuit && (!partner.pursuit.home || partner.pursuit.crossing)) return;
    const bay = partner.inside;
    const coverDoor = bay !== call.room;
    const last = coverDoor ? (bay ? pt(3, 6) : pt(5, 1)) : call.point;
    partner.pursuit = { last, reaction: .28 * pace, grip: 0, lost: .01, checking: 0, backup: true, coverDoor };
    partner.wait = 0;
    if (partner === this.patrolGuard) {
      this.next = undefined;
      this.assign('pursue', last);
    }
    this.reportBy = call.sender;
    this.radioSender = call.radio ? call.sender : undefined;
    this.reportUntil = this.time + 1.8 * pace;
    this.report = call.radio ? (call.room ? 'Рация · В приёмке! К десятой!' : 'Рация · На складе! К десятой!') :
      'На помощь!';
    if (call.radio) this.audio.push('dispatch');
  }
  private crossInPursuit(owner: Guard, chase: Pursuit, dt: number) {
    const duration = stride / (chase.home ? owner.route.speed : 3.35);
    if (!chase.crossing) {
      if (this.guards.some(npc => npc !== owner && (npc.crossing || npc.pursuit?.crossing))) return;
      chase.entering = !owner.inside;
      this.watch!.open(this.time, duration);
      chase.crossing = duration;
    }
    const entering = !!chase.entering;
    chase.crossing = Math.max(0, chase.crossing - dt);
    const step = thresholdStep(entering, chase.crossing, duration);
    owner.heading = entering ? pi : 0;
    owner.inside = step.inside;
    owner.pos = step.pos;
    if (chase.crossing) return;
    if (owner instanceof ReceivingWatch)
      owner.step = owner.route.next(owner.route.index(entering ? 'reader' : 'exit'));
    chase.through = false;
    chase.last = step.pos;
    chase.checking = 0;
    chase.lost = .01;
    if (chase.home) {
      this.pursuit = undefined;
      this.resume();
    }
  }
  get exposedAtTunnel() {
    return this.transit?.id === 'tunnel' &&
      (this.crossingProgress <= tunnelCover.start || this.crossingProgress >= tunnelCover.end);
  }
  // Called only after identification, or while checking a previous sighting.
  // Never query Ren's current tile for navigation without live contact.
  followRen(owner: Guard, dt: number, contact: boolean) {
    const duty = owner === this.watch;
    const { pos: here, inside: bay } = owner;
    if (owner.pursuit?.crossing) {
      this.crossInPursuit(owner, owner.pursuit, dt);
      return;
    }
    if (!owner.pursuit) {
      if (this.chanceReady) {
        this.useChance();
        this.record(gear.chance);
        this.audio.push('vent');
        owner.suspicion = 0;
        owner.visible = false;
        return;
      }
      this.seen++;
      this.audio.push('alarm');
      this.msg = '';
      owner.pursuit = { last: round(this.pos), reaction: reactionTime, grip: 0, lost: 0, checking: 0 };
      this.notifyPartner(duty, bay, owner.pursuit.last);
      owner.wait = 0;
      if (!duty) {
        this.assign('pursue', owner.pursuit.last);
        this.next = undefined;
      }
    }
    const chase = owner.pursuit;
    const visible = contact || owner.visible;
    if (visible) {
      chase.home = chase.through = chase.backup = chase.coverDoor = false;
      chase.last = round(this.pos);
      // Remember only a witnessed entry. A reversal under cover stays secret.
      chase.tunnelExit = this.transit?.id === 'tunnel' && this.crossingProgress <= tunnelCover.start
        ? this.transit.to : undefined;
      chase.lost = chase.checking = 0;
    } else chase.lost += dt;
    const intercept = !visible && chase.tunnelExit;
    const door = bay ? receivingDoor.room : receivingDoor.hall;
    const goal = chase.through ? door : intercept || chase.last;
    const urgent = intercept || chase.through || chase.backup;
    owner.suspicion = visible ? 1 : 0;
    if (!duty) this.target = goal;

    const facing = visible ? this.pos : chase.coverDoor && same(here, goal) ? door : goal;
    if (!same(here, facing)) owner.heading = angle(here, facing);
    if (chase.reaction > 0) {
      chase.reaction = Math.max(0, chase.reaction - dt);
      return;
    }
    // A sight line across a low railing does not allow a grab through it.
    const close = visible && (!this.transit || this.exposedAtTunnel) &&
      dist(here, this.pos) < .69 && this.guardReach(owner, this.pos);
    chase.grip = close ? chase.grip + dt : 0;
    if (chase.grip >= gripTime) {
      this.outcome = 'lost';
      this.reason = duty ? 'Рэна задержал дежурный приёмки' : 'Рэна задержал патрульный';
      this.msg = '';
      return;
    }

    if (chase.through && same(here, door)) {
      this.crossInPursuit(owner, chase, dt);
      return;
    }
    // Slow down to check the corner when the runner slips out of sight.
    if (!visible && !urgent && chase.lost < .38 * pace) return;
    if (!chase.next) {
      const cell = round(here);
      if (!same(cell, here)) chase.next = cell;
      else if (urgent || chase.lost < 3 * pace) {
        chase.next = bay ? receivingLayout.route(cell, goal)?.[0] :
          urgent && this.linked ? this.patrolReturnStep(cell, goal) : path(this, cell, goal)?.[0];
      }
    }
    if (chase.next) {
      const q = chase.next;
      if (!bay && !passable(this, here, q)) {
        // A door or a moved cart can invalidate the next tile mid-stride.
        chase.next = same(here, round(here))
          ? undefined
          : pt(q.x + Math.sign(here.x - q.x), q.y + Math.sign(here.y - q.y));
        return;
      }
      const p = advance(here, q, dt * (chase.home ? 1.55 : visible || urgent ? 4.65 : 1.95));
      owner.pos = p;
      if (same(p, q)) chase.next = undefined;
      return;
    }
    if (!visible) {
      chase.checking += dt;
      if (chase.checking >= (intercept || chase.coverDoor ? 3.6 * pace : checkTime)) {
        if (bay && !duty) {
          chase.home = chase.through = true;
          chase.checking = 0;
        } else owner.pursuit = undefined;
        if (!duty && !bay) this.resume();
        if (!this.localChase && !this.incoming && this.inReceiving === bay && !this.inRelay)
          this.note('Ты оторвался. Можно продолжать', 'feedback', 'Ты оторвался');
      }
    }
  }

  private see(dt: number) {
    const { visible, distance, contact, identified } = this.patrolGuard.observe(this, dt);
    if (this.guardInside || this.pursuit?.crossing) {
      if (this.pursuit || identified) this.followRen(this.patrolGuard, dt, contact);
      return;
    }
    const lead = this.rackLead;
    this.rackLead = undefined;
    if (this.pursuit) {
      this.followRen(this.patrolGuard, dt, contact);
      return;
    }
    if (this.mode !== 'aim') {
      if (identified) {
        if (this.capture) {
          if (this.searchingBelow) {
            // The flashlight can reveal Ren below the hatch, but the patrol
            // cannot grab him through the floor.
            this.detected = 0;
            this.assign('investigate', fixed.service, 1.2);
          } else this.followRen(this.patrolGuard, dt, contact);
          return;
        }
        // Intercept the first lock before an alarm or a shot. The guard
        // checks the last real sighting and still hears the player's steps.
        if (this.chanceReady) {
          this.useChance();
          this.inSight = false;
          this.detected = 0;
          if (this.searchingBelow) this.assign('report', this.guard, 2.8);
          else this.assign('investigate', round(this.pos), cloakDuration);
          this.record(gear.chance);
          this.audio.push('vent');
          this.msg = '';
          return;
        }
        this.seen++;
        if (!this.alarm) this.audio.push('alarm');
        this.assign('aim', this.inRelay ? this.pos : round(this.pos));
        this.aimDuration = !this.inRelay && distance <= 1.3 ? 0.42 : 0.72;
        this.shot = Math.max(this.aimDuration, this.shieldUntil - this.time);
        this.detected = 1;
        this.msg = '';
      }
    }
    if (!visible && !contact) {
      const lostAim = this.mode === 'aim';
      if (lostAim) {
        this.shot = this.detected = 0;
        if (this.alarm) {
          this.assign('respond', round(this.hallTarget));
          return;
        }
        this.audio.push('radio');
      }
      // Never track a hidden player. Check the predicted exit or report in place.
      if (lead && !this.alarm && !this.cloakLeft) this.assign('checkExit', lead);
      else if (lostAim) {
        this.assign('report', this.guard, 2.8);
        this.note('Контакт потерян. Есть время уйти', 'feedback', 'Контакт потерян');
      }
      return;
    }
    if (visible) this.rackLead = this.observedRackExit();
    if (this.mode !== 'aim') return;
    if (!this.searchingBelow) this.target = round(this.pos);
    this.shot = Math.max(0, this.shot - dt);
    if (this.time < this.shieldUntil || (this.shot > 0 && !contact)) return;
    if (!contact) {
      this.fired = { t: this.time, from: this.guard, to: this.pos };
      this.audio.push('shot');
    }
    if (this.armor) {
      this.armor = false;
      this.aimDuration = this.shot = 1.3;
      this.shieldUntil = this.time + this.shot;
      this.note('Броня разбита! Уходи за укрытие', 'feedback', 'Броня разбита!');
    } else {
      this.outcome = 'lost';
      this.reason = this.searchingBelow
        ? 'Охранник заметил Рэна в свете фонаря'
        : contact
        ? 'Охранник перехватил тебя вплотную'
        : 'Не успел выйти из сектора огня';
      this.msg = '';
    }
  }
  patrolReturnStep(from: Point, stop: Point) {
    if (!this.open && vault(from) && !vault(stop)) {
      if (!same(from, inside)) return path(this, from, inside)?.[0];
      this.guardDoor(true);
    }
    return path(this, from, stop)?.[0];
  }
  private setVaultDoor(open: boolean) {
    const travel = this.shutterTravel;
    const start = open ? travel : 1 - travel;
    this.doorChanged = start ? this.time - this.shutterDelay - start * this.shutterDuration : this.time;
    this.open = open;
    this.doorVisit = undefined;
  }
  private guardDoor(open: boolean) {
    if (open && this.doorLocked) return;
    if (!this.guardHasCard) {
      if (open && !this.guardInside && (same(this.guard, threshold) || same(this.guard, inside)))
        this.raiseAlarm('pass');
      return;
    }
    this.setVaultDoor(open);
    this.audio.push('power');
  }
  private updateReader() {
    // A completed check lasts until the guard leaves. Stealing the pass
    // while he puts it away is only discovered on his next visit.
    if (this.doorVisit === 'inspected') {
      const left = this.open ? !vault(this.guard) && dist(this.guard, fixed.door) >= 3.3 : !same(this.guard, threshold);
      if (!left) return;
      this.doorVisit = undefined;
    }
    if (this.atReader && !this.open && !this.doorLocked && !this.guardHasCard) {
      this.raiseAlarm('pass');
    } else if (!this.open && this.cardCheck === 1) {
      this.guardDoor(true);
      this.doorVisit = 'scan';
    } else if (this.doorVisit === 'scan' && !this.cardCheck) {
      if (this.warehouseControls && this.pos.x === 2 && this.pos.y > 2 && this.pos.y < 3) return;
      this.guardDoor(false);
      this.doorVisit = 'inspected';
    }
  }
  private finishInspection() {
    // Inspect an open vault once. Only returning recovered cargo calls for
    // a separate sealing action, and that requires the original badge.
    this.doorVisit = 'inspected';
    this.resume();
  }
  private inspectRoom() {
    if (this.mode === 'report' || this.mode === 'repair' || this.mode === 'returnCase') return;
    if (this.mode === 'recover') {
      if (this.parcel.kind !== 'floor' || this.caseInReceiving || !same(this.parcel.p, this.target))
        this.assign('search', this.guard, 1.3);
      return;
    }
    if (this.parcel.kind === 'floor' && !this.caseInReceiving &&
        !(this.delivery && same(this.parcel.p, receivingDoor.hall)) &&
        this.sees(this.parcel.p, false, false)) {
      this.assign('recover', this.parcel.p);
      return;
    }
    if (this.mode === 'seal' && !this.guardHasCard) {
      this.finishInspection();
      return;
    }
    if ((this.mode === 'checkDoor' || this.mode === 'seal') && !this.open) {
      this.resume();
      return;
    }
    if (
      (this.mode === 'patrol' ||
        this.mode === 'search' ||
        (this.mode === 'investigate' && same(this.target, threshold))) &&
      this.open && !this.doorVisit &&
      !vault(this.guard) &&
      dist(this.guard, fixed.door) < 3.3 &&
      (this.atReader || this.sees(fixed.door, false, false))
    ) {
      this.assign('checkDoor', inspectionPoint);
    }
  }
  private patrol(dt: number) {
    const turn = (target: number) => this.patrolGuard.turn(target, dt);
    if (this.mode === 'aim') {
      // Freeze even mid-step. Keep next so the search resumes on the grid.
      turn(angle(this.guard, this.searchingBelow ? fixed.service : this.hallTarget));
      return;
    }
    if (this.alarm) this.assign('respond', round(this.hallTarget));
    else this.inspectRoom();
    // A sighting or a case already being recovered takes priority over
    // the radio. Once dispatched, a distraction can break the intercept.
    if (
      this.dispatchAlert &&
      !this.missingReported &&
      this.mode !== 'report' &&
      this.mode !== 'recover' &&
      this.mode !== 'returnCase' &&
      !this.alarm
    ) {
      this.missingReported = true;
      this.assign('intercept', liftPost, 0.65 * pace);
    } else if (
      this.mode === 'patrol' &&
      this.patrolGuard.stop.name === 'cargo' &&
      this.wait > 2 &&
      this.wait < 2.5 &&
      this.power &&
      !this.diagnosticLeft &&
      !this.delivery && this.parcel.kind !== 'home' &&
      !this.missingReported
    ) {
      this.missingReported = true;
      this.assign('intercept', liftPost, 3.7);
      this.audio.push('radio');
      this.note('Охранник заметил пропажу и проверит лифт');
    }
    if (this.wait > 0) {
      // A noise only attracts the patrol. A report requires time at the open hatch.
      this.hatchInspection = this.checkingHatch ? this.hatchInspection + dt : 0;
      if (this.hatchInspection >= 1.65 * pace) {
        if (this.guardHasCard && !this.doorLocked) {
          this.doorLocked = true;
          if (this.open) this.guardDoor(false);
          this.audio.push('radio');
          this.record('Блокировка 09');
          this.note('Дверь 09 заблокирована. Охранник проверяет лаз');
        }
        this.assign('sweep', fixed.service, sweepDuration);
      }
      // Hold the light on the first sign of movement. Ren can slip out of the spot.
      if (this.mode !== 'sweep' || !this.inSight || this.changingFloor || this.detected < 0.24)
        this.patrolGuard.countDown(dt);
      if (this.mode === 'patrol' || this.mode === 'intercept')
        turn(this.checkingRack ? rackHeading : this.patrolGuard.stop.face);
      else if (this.mode === 'watchLift')
        turn(-0.75 * pi + 0.85 * Math.cos((2 * pi * this.wait) / liftWatchDuration));
      else if (this.mode === 'inspect' || this.mode === 'checkExit') turn(angle(this.guard, this.target));
      else if (this.guardingHatch)
        turn(angle(this.guard, fixed.service));
      else if (this.mode === 'search') this.heading += dt * 1.65;
      else if (this.mode === 'repair') turn(pi);
      else if (this.mode === 'seal') turn(pi);
      else if (this.mode === 'checkDoor' || this.mode === 'returnCase') turn(angle(this.guard, this.delivery && this.mode === 'returnCase' ? receivingDoor.hall : fixed.case));
      if (!this.wait) {
        if (this.mode === 'patrol') {
          this.patrolGuard.nextStop();
          this.resume();
        } else if (this.mode === 'checkDoor') this.finishInspection();
        else if (this.mode === 'seal') {
          if (this.warehouseControls && this.pos.x === 2 && this.pos.y > 2 && this.pos.y < 3) this.wait = 0.15;
          else {
            this.guardDoor(false);
            this.doorVisit = 'inspected';
            this.resume();
          }
        } else if (this.mode === 'recover') {
          this.parcel = { kind: 'guard' };
          if (this.focus === 'case') this.focus = undefined;
          if (this.queued?.id === 'case') this.queued = undefined;
          this.audio.push('coin');
          this.note('Охранник забрал К-17 и несёт его обратно');
          this.assign('returnCase', this.delivery ? receivingDoor.hall : pedestal);
        } else if (this.mode === 'returnCase') {
          if (this.delivery) {
            this.parcel = this.floorCase(receivingDoor.hall, false);
            this.note('Охранник оставил кейс у двери 10');
            this.resume();
            return;
          }
          this.parcel = { kind: 'home' };
          this.missingReported = false;
          this.dispatchAlert = false;
          if (!this.inReceiving) this.audio.push('step');
          this.note('К-17 снова в хранилище');
          if (this.guardHasCard) this.assign('seal', threshold);
          else this.finishInspection();
        } else if (
          this.mode === 'report' ||
          this.mode === 'watchLift' ||
          this.mode === 'search' ||
          this.mode === 'checkExit' ||
          this.mode === 'sweep' ||
          this.mode === 'inspect'
        )
          this.resume();
        else if (this.mode === 'repair' && same(this.guard, pt(7, 1))) {
          this.power = true;
          this.audio.push('power');
          this.resume();
          this.note('Охранник вернул свет');
        }
      }
      return;
    }
    if (!this.next) {
      // Stop on the rim instead of standing on the open grate.
      if (this.approachingHatch && this.hatchOpen && dist(this.guard, fixed.service) === 1) {
        this.assign('search', fixed.service, 3.8);
        return;
      }
      // Watch from beside the opening. Leave the exit free and walk around the cargo.
      const goal = this.mode === 'checkExit' ? pt(this.target.x - 1, this.target.y) : round(this.target);
      const target = clear(this, goal)
        ? goal
        : dirs
            .map((d) => pt(goal.x + d.x, goal.y + d.y))
            .filter((t) => clear(this, t))
            .sort((a, b) => dist(a, this.guard) - dist(b, this.guard))[0];
      // Only a guard with a reason to enter unlocks the shutter from outside.
      if (
        !this.open &&
        vault(this.guard) !== vault(goal) &&
        (vault(this.guard) ||
          this.mode === 'respond' ||
          this.mode === 'recover' ||
          this.mode === 'returnCase')
      ) {
        const handle = vault(this.guard) ? inside : threshold;
        if (same(this.guard, handle)) this.guardDoor(true);
        else this.next = path(this, this.guard, handle)?.[0];
      }
      // A landing inside the locked vault can be investigated from the railing.
      if (
        this.mode === 'investigate' &&
        !this.open &&
        goal.x <= 3 &&
        goal.y <= 2 &&
        (this.guard.x >= 4 || this.guard.y >= 3)
      )
        this.next = path(this, this.guard, pt(4, goal.y))?.[0];
      this.next ??= target && path(this, this.guard, target)?.[0];
      if (!this.next) {
        if (this.mode === 'respond') turn(angle(this.guard, this.hallTarget));
        else if (this.mode === 'intercept' && this.dispatchAlert && same(this.guard, liftPost))
          this.assign('watchLift', liftPost, liftWatchDuration);
        else if (this.mode === 'checkExit' && same(this.guard, goal)) this.wait = 3.6 * pace;
        else if (this.mode === 'checkDoor') this.wait = 2.2;
        else if (this.mode === 'seal') this.wait = 0.72;
        else if (this.mode === 'recover' && same(this.guard, goal)) this.wait = 0.95;
        else if (this.mode === 'returnCase' && same(this.guard, goal)) this.wait = 0.8;
        else if (this.mode === 'patrol') this.wait = this.patrolGuard.stop.wait;
        else if (this.mode === 'repair') this.wait = 3.6;
        else if (this.divertingPatrol && same(this.guard, liftPost))
          this.assign('inspect', fixed.lift, 6 * pace);
        else if (this.mode === 'investigate' && same(goal, this.cart) && dist(this.guard, goal) === 1)
          this.assign('inspect', goal, 4);
        else this.assign('search', this.guard, 3.8);
        return;
      }
    }
    const speed = this.mode === 'respond' ? 3.92 :
      this.mode === 'patrol' || this.mode === 'returnCase' ? this.patrolGuard.route.speed : 2.14;
    if (this.patrolGuard.walkTo(this.next, dt, speed, true)) this.next = undefined;
  }
  holdTunnel() {
    const tr = this.transit;
    if (tr?.id !== 'tunnel' || this.crossingProgress >= tunnelCover.end) return;
    this.stop();
    tr.hold = true;
  }
  private blocked(p: Point) {
    const duty = this.watch;
    return !this.inReceiving && ((!this.guardInside && dist(p, this.guard) < 0.8) || !!(this.next && same(this.next, p)) ||
      (this.capture && !!duty && !duty.inside && dist(p, duty.pos) < .8));
  }
  private exitTowards(target: Point) {
    const { from, to } = this.transit!;
    // A tap on the rack itself is equidistant and continues the current crossing.
    return this.leaveTunnel(dist(target, from) < dist(target, to));
  }
  leaveTunnel(back = false) {
    const tr = this.transit;
    if (!tr || tr.heldAt === undefined) return false;
    if (this.blocked(back ? tr.from : tr.to)) {
      this.note('У выхода охранник. Можно выждать или развернуться', 'feedback', 'У выхода охранник');
      return false;
    }
    const progress = this.crossingProgress;
    if (back) [tr.from, tr.to] = [tr.to, tr.from];
    tr.t = this.time - tr.duration * (back ? 1 - progress : progress);
    tr.hold = false;
    tr.heldAt = undefined;
    this.route = [tr.to];
    this.facing = angle(tr.from, tr.to);
    this.msg = '';
    return true;
  }
  private cross(before: number) {
    const tr = this.transit!;
    const { id, from, to } = tr;
    if (this.beforeVault || this.waitingInside) return;
    if (tr.thrown && before < tr.t && (this.blocked(to) || this.parcel.kind !== 'floor')) {
      this.transit = undefined;
      this.route = [];
      this.stop();
      this.note('Выход перекрыт. Кейс остался за перилами');
      return;
    }
    let t = this.crossingProgress;
    if (id === 'tunnel') {
      if (this.cargo && !tr.scraped && t >= 0.17) {
        tr.scraped = true;
        this.audio.push('scrape');
        this.noise(fixed.tunnel, this.passageNoise(id));
      }
      // During a witnessed interception the player must choose to hide.
      const ambush = [this.pursuit, this.watch?.pursuit].some(p => p?.tunnelExit && same(p.tunnelExit, to));
      if ((tr.hold && t >= 0.5) || (!ambush && t >= 0.68 && t < tunnelCover.end && this.blocked(to))) {
        t = Math.min(t, 0.8);
        tr.heldAt = tr.t + t * tr.duration;
        this.stop();
        if (!tr.hold) this.note('У выхода охранник. Рэн затаился');
      }
    }
    if (this.changingFloor) {
      if (Math.floor(t * 12) > Math.floor(((before - tr.t) / tr.duration) * 12) && t > .1 && t < .95)
        this.audio.push('step');
      if (t >= .5 && this.inRelay === tr.up) {
        this.inRelay = !tr.up;
        this.inReceiving = !!tr.up && id === 'duct';
        this.pos = to;
        if (this.inRelay && this.ductEnabled) this.ductKnown = true;
      }
      if (t >= 1) {
        this.route = this.inRelay && id === 'service' ? [duct.landing] : [];
        this.transit = undefined;
        this.audio.push('step');
        if (id === 'duct' && tr.up && this.steamPrimed) {
          this.steamPrimed = false;
          this.purge();
        }
        if (id === 'duct') this.record(tr.up ? 'Через лаз в приёмку' : 'Из приёмки в вентиляцию');
      }
      return;
    }
    this.pos = advance(from, to, dist(from, to) * t * t * (3 - 2 * t));
    if (t < 1) return;
    this.pos = to;
    this.route.shift();
    if (!this.inReceiving) this.trail.push(to);
    this.transit = undefined;
    this.audio.push('step');
    if (id === 'rail' && this.noise(to, this.passageNoise(id), this.inReceiving)) this.note('Охранник услышал приземление');
    if (id === 'rail' && this.canPickUp && this.parcel.kind === 'floor' && same(this.parcel.p, to)) {
      this.parcel = { kind: 'ren' };
      this.effect = { item: 'case', kind: 'use', p: to, q: to, t: this.time };
      this.audio.push('coin');
    }
    if (id === 'tunnel' && this.cargo) {
      this.audio.push('scrape');
      this.noise(to, this.passageNoise(id));
    }
  }
  // Integrate long frames in small steps even when a lock starts mid-frame.
  advanceFrame(seconds: number) {
    while (seconds > 0 && !this.outcome) {
      const frame = Math.min(seconds, 1 / 60);
      this.tick(frame);
      seconds -= frame;
    }
  }
  tick(dt: number) {
    if (this.outcome || !this.started) return;
    if (this.departing) {
      if (this.ride > 0) {
        this.ride = Math.max(0, this.ride - dt / rideDuration);
        if (this.ride === 0) this.audio.push('impact');
      } else if ((this.settling += dt) >= 0.2 * pace) this.outcome = 'won';
      return;
    }
    if (this.ascending) {
      this.ride = Math.min(1, this.ride + dt / rideDuration);
      if (this.ride === 1) this.audio.push('impact');
      return;
    }
    const before = this.time;
    this.time += dt;
    if (this.shipmentAt && this.time >= this.shipmentAt) this.requestPickup();
    if (this.diagnosticLeft) {
      const previous = this.diagnosticSeconds;
      this.diagnosticLeft = Math.max(0, this.diagnosticLeft - dt);
      if (this.diagnosticLeft < 1e-8) {
        this.diagnosticLeft = 0;
        if (this.parcel.kind === 'home') {
          this.audio.push('terminal');
          if (this.sensorsArmed) this.note('Лазеры К-17 снова активны');
        } else if (this.parcel.kind !== 'guard' && !this.missingReported) {
          this.dispatchAlert = true;
          this.audio.push('radio');
          this.note('Пропажа К-17 · Сигнал отправлен охране');
        }
      } else if (previous <= 4 && this.diagnosticSeconds < previous) this.audio.push('countdown');
    }
    if (
      this.alarm &&
      Math.floor((this.time - this.alarmAt) / pace) > Math.floor((before - this.alarmAt) / pace)
    )
      this.audio.push('siren');
    if (
      this.cartRattle &&
      Math.floor((this.cartRattleUntil - before) / cartBeat) > Math.floor(this.rattlePhase) &&
      this.cartRattle < rattleDuration - 0.6 * pace
    )
      this.audio.push('cart');
    if (this.parcel.kind === 'flight' && this.time >= this.parcel.lands) {
      const p = this.parcel.to;
      this.parcel = this.floorCase(p, !!this.parcel.receiving);
      this.audio.push('impact');
      if (this.noise(p, caseImpact, this.caseInReceiving)) this.note('Охранник услышал удар кейса');
    }
    if (this.bolt && before < this.bolt.lands && this.time >= this.bolt.lands) {
      this.audio.push('coin');
      const heard = this.noise(this.bolt.to, 5);
      if (this.mode !== 'aim') this.note(heard ? 'Охранник услышал звон гайки' : 'Звон остался без ответа');
    }
    if (this.leavingLocker) this.leaveLocker(false);
    if (this.radioAt && this.time >= this.radioAt) {
      this.radioAt = 0;
      this.rangAt = this.time;
      this.noise(pt(1, 6), 10);
      this.audio.push('radio');
    }
    if (this.transit) {
      this.cross(before);
    } else if (this.route.length && this.doorProgress === 1) {
      const q = this.route[0];
      const doorOrder = this.queued?.id === 'door';
      const deskOrder = this.queued?.id === 'computer' && this.route.length === 1;
      // Stop short of an occupied destination. A path through the patrol
      // or a guard walking into Ren still causes physical contact.
      if (
        this.quiet &&
        this.warehouseControls &&
        !this.danger &&
        !this.guardInside && dist(q, this.guard) < 0.8 &&
        same(this.pos, round(this.pos)) &&
        (doorOrder || deskOrder || (!this.queued && this.route.length === 1 && this.behindGuard))
      ) {
        this.stop();
        if (doorOrder) this.note('Охранник у двери. Дай ему отойти', 'feedback', 'Охранник у двери');
        if (deskOrder) this.note('Охранник за компьютером');
      } else if (this.warehouseControls && !passable(this, this.pos, q)) {
        this.route = [];
        this.stop();
        this.note('Проход закрылся. Выбери другой путь', 'feedback', 'Проход закрылся');
      } else {
        const next = advance(this.pos, q, dt * this.walkSpeed);
        // Follow the rendered displacement on either bend, in either direction.
        if (next.x !== this.pos.x || next.y !== this.pos.y)
          this.facing = this.inRelay ? angle(ductPosition(this.pos), ductPosition(next)) : angle(this.pos, q);
        this.pos = next;
        if (same(this.pos, q)) {
          this.route.shift();
          if (this.warehouseControls) this.trail.push(q);
          this.audio.push('step');
          if (!this.quiet && (this.receivingControls || (this.warehouseControls && !this.muffled(q))))
            this.noise(q, !this.inReceiving && q.y === 5 ? 3.3 : 1.75, this.inReceiving);
        }
      }
    }
    this.discoverGrate();
    if (!this.route.length && this.relayOrder) this.relayArrival();
    this.finishCut();
    this.checkSensors();
    if (this.alarm && this.lockdownLeft <= 0) {
      this.outcome = 'lost';
      this.reason = 'Сработала полная блокировка склада';
      return;
    }
    this.see(dt);
    if (this.outcome) return;
    const watch = this.watch;
    if (watch) {
      watch.tick(this, dt);
      if (this.outcome) return;
      if (this.machineOrder && !this.route.length) this.startMachine(this.machineOrder);
      this.updateCabinet();
    }
    this.deliverCall();
    if (this.crossingRequested && !this.route.length) this.crossReceiving();
    if (this.queued && !this.route.length) this.onArrival();
    if (!this.locked && !watch?.talking && !this.pursuit) this.patrol(dt);
    this.updateReader();
    if (!this.locked) this.checkTheft();
  }
  // Forecast the patrol if Ren stays out of sight. Delayed noises still fire.
  forecast() {
    const future = Object.assign(new Game(), this, {
      audio: [],
      patrolGuard: this.patrolGuard.copy(),
      watch: this.watch?.copy(),
      cabinet: { ...this.cabinet, collecting: false },
      used: new Set(this.used),
      route: [],
      queued: undefined,
      transit: undefined,
      relayOrder: undefined,
      machineOrder: undefined,
      crossingRequested: false,
      hidden: true,
      leavingLocker: false,
    });
    future.theftTarget = undefined;
    const result: Point[] = [];
    for (let i = 1; i <= 120; i++) {
      future.tick(0.05);
      if (i % 6 === 0) result.push(future.guard);
    }
    return result;
  }
}

const conversation = ['Где запасная карта 09?', 'В приёмке, у шторы.'];
const lineDuration = 2 * pace;
const talkDuration = conversation.length * lineDuration;

function bayLine(a: Point, p: Point, solid = false) {
  const d = dist(a, p);
  if (!d) return true;
  return receivingLayout.distance(a, (p.x-a.x)/d, (p.y-a.y)/d, solid ? receivingLayout.blocks : receivingLayout.high) >= d - 1e-8;
}

export class ReceivingWatch extends Guard {
  constructor() {
    const start = pt(5, 2);
    super(start, angle(start, entrance.p), 0, circuit);
    this.step = this.route.index('start');
  }
  private returning = false;
  private inspection = 0;
  private longRound = false;
  startInside() {
    this.longRound = true;
    this.inside = true;
    this.talking = this.firstRound = false;
    this.step = this.route.index('desk');
    this.pos = this.stop.p;
    this.waitAt();
  }
  inspectBelt() {
    if (!this.inside || this.crossing || this.pursuit || this.visible) return false;
    this.inspection = 2.5 * pace;
    this.returning = true;
    this.wait = 0;
    this.returnStep = same(this.pos, round(this.pos)) ? undefined : round(this.pos);
    return true;
  }
  private returnStep?: Point;
  private searchLeft = 0;
  hear(g: Game, p: Point, radius: number, inside: boolean) {
    if (!super.hear(g, p, radius, inside)) return false;
    this.talking = false;
    this.inspection = this.wait = 0;
    this.returning = true;
    this.searchLeft = 3.8;
    this.returnStep = same(this.pos, round(this.pos)) ? undefined : round(this.pos);
    return true;
  }
  talking = true;
  private firstRound = true;
  missing = false;
  passStolen = false;
  openUntil = 0;
  opened = -1;
  private noticeUntil = 0;
  private aimed = 0;
  blocksDoor() {
    const landing = this.inside ? receivingDoor.room : receivingDoor.hall;
    return !!this.crossing || !!this.pursuit?.crossing || dist(this.pos, landing) < .75;
  }
  badge() { return this.passStolen ? undefined : '10' as const; }
  get scanning() {
    return !this.pursuit && this.stop.activity === 'reader' && this.wait > 0 && !this.passStolen;
  }
  speech(time: number) {
    if (time < this.noticeUntil) return { second: true, text: 'Где мой пропуск?!' };
    const i = Math.floor(time / lineDuration);
    if (this.talking && conversation[i]) return { second: i % 2 === 1, text: conversation[i] };
  }
  private readonly slide = .18;
  open(time: number, duration: number) {
    // Reverse a closing leaf from its current position on an immediate return.
    this.opened = time - this.aperture(time) * this.slide;
    this.openUntil = Math.max(this.openUntil, time + duration + this.slide);
  }
  aperture(time: number) {
    return Math.max(0, Math.min(1, (time - this.opened) / this.slide, (this.openUntil - time) / this.slide));
  }
  canSteal(g: Game) {
    return g.started && !g.locked && !g.ascending && !g.hidden && !g.transit && !g.inRelay &&
      g.quiet && !this.passStolen && !g.hasTen && this.canReachPass(g, g.pos);
  }
  steal(g: Game) {
    if (!this.canSteal(g)) return;
    g.stop();
    this.passStolen = true;
    g.hasTen = true;
    g.facing = angle(g.pos, this.pos);
    g.effect = { kind: 'steal', badge: '10', p: g.pos, q: this.pos, t: g.time };
    g.respond('ren', 'accepted', '+ №10', 'Пропуск №10 · Приёмка');
    g.audio.push('coin');
  }
  private checkPlayer(g: Game, dt: number) {
    const { contact, identified } = this.observe(g, dt);
    if (g.capture) {
      if (this.pursuit || identified) {
        g.followRen(this, dt, contact);
        if (this.pursuit) {
          this.returning = true;
          this.returnStep = undefined;
        }
      }
      return;
    }
    this.aimed = this.visible && this.suspicion === 1 ? this.aimed + dt : 0;
    if (this.aimed > .65 || contact) {
      g.seen++;
      g.outcome = 'lost';
      g.reason = 'Тебя заметил дежурный приёмки';
    }
  }
  tick(g: Game, dt: number) {
    this.checkPlayer(g, dt);
    if (this.talking) {
      if (g.time < talkDuration && g.mode === 'patrol' && !g.alarm && !this.visible && !g.inSight) return;
      this.talking = false;
      if (g.mode === 'patrol') g.wait = dt;
    }
    if (this.pursuit) {
      this.inspection = 0;
      this.sound = undefined;
    }
    if (this.aimed || this.pursuit || g.locked) return;
    if (this.crossing) {
      this.crossing = Math.max(0, this.crossing - dt);
      const step = thresholdStep(this.step === this.route.next(this.route.index('reader')), this.crossing, stride / this.route.speed);
      this.inside = step.inside;
      this.pos = step.pos;
      return;
    }
    const stop = this.sound ? { p: this.sound, face: this.heading, wait: 0 } : this.inspection ? { p: pt(2, -2), face: pi, wait: 0 } : this.stop;
    // After leaving the circuit, walk back around obstacles to the same stop.
    if (this.returning) {
      if (same(this.pos, stop.p)) {
        if (this.sound) {
          this.heading += dt * 1.65;
          this.searchLeft -= dt;
          if (this.searchLeft <= 0) this.sound = undefined;
          return;
        }
        if (this.inspection) {
          this.heading = pi;
          this.inspection = Math.max(0, this.inspection - dt);
          return;
        }
        this.returning = false;
        this.waitAt(stop);
      } else {
        this.returnStep ??= this.inside
          ? receivingLayout.route(this.pos, stop.p)?.[0]
          : g.patrolReturnStep(this.pos, stop.p);
        if (!this.returnStep) {
          // A sound can come from the far side of the locked shutter.
          if (this.sound) this.sound = this.pos;
          return;
        }
        if (this.walkTo(this.returnStep, dt, this.sound ? 2.14 : this.route.speed)) this.returnStep = undefined;
        return;
      }
    }
    const navigate = (from: Point, to: Point) => this.inside ? receivingLayout.route(from, to) : path(g, from, to);
    if (!this.patrolSegment(dt, navigate, this.firstRound ? 1.65 : undefined)) {
      if (same(this.pos, this.stop.p)) this.firstRound = false;
      return;
    }
    if (this.stop.activity === 'reader' && this.passStolen) {
      if (!this.missing) this.noticeUntil = g.time + 2.4;
      this.missing = true;
      this.step = this.route.next(this.route.index('exit'));
      return;
    }
    if (this.stop.enter) {
      if (g.pursuit?.crossing) return;
      this.crossing = stride / this.route.speed;
      this.open(g.time, this.crossing);
    }
    this.nextStop();
    if (this.stop.name === 'crossAisle') {
      if (!this.longRound) this.step = this.route.index('returnAisle');
      this.longRound = !this.longRound;
    }
  }
}
