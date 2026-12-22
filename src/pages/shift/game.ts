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
  service: pt(2, 7),
  door: pt(2, 2.5),
  light: pt(7, 0),
  computer: pt(5, 0),
  radio: pt(0, 6),
  locker: pt(0, 4),
  lift: pt(7, 7),
  tunnel: pt(7, 3),
  rail: pt(3.5, 1),
};
export const sensorRadius = 1.26;
// Normalized interval beneath the rack, shared by visibility and the crawl pose.
export const tunnelCover = { start: 0.18, end: 0.82 } as const;
// Both floors share the same horizontal coordinates. Fourteen ladder rungs separate them.
export const relayDepth = 14 * 0.309;
export const relay = { button: pt(0, 7), exit: fixed.service };
export const relaySwitch = { x: -0.062, y: 6.997, z: 1.197 - relayDepth };
const sweepDuration = 5.2 * pace;
export const beamRadius = 0.74;
export type RelayAction = keyof typeof relay;
export const liftDrop = 2.54;
function relayFloor(p: Point) {
  return same(p, relay.exit) || same(p, relay.button) || (p.x >= 0 && p.x <= 2 && p.y === 6);
}
const barrelStop = pt(1, 7);
const cartBeat = 0.85 * pace;
const rattleDuration = 5 * pace;
const highCover = [pt(-2, -2), pt(-2, -1), pt(2, -2), pt(5, 6), pt(6, 3), fixed.tunnel];
export const blocks = [...highCover, fixed.case, pt(-2, 0), pt(2, -1)];
// A crouch changes the guard's sight line, never collisions or implant range.
export function obstacles(s: Game, sight: boolean) {
  return sight && !s.quiet ? highCover : [...blocks, s.cart, s.barrel];
}
export type Sound =
  | 'coin'
  | 'alarm'
  | 'siren'
  | 'power'
  | 'terminal'
  | 'countdown'
  | 'radio'
  | 'vent'
  | 'shot'
  | 'cart'
  | 'step'
  | 'impact'
  | 'scrape';
type CaseState =
  | { kind: 'home' | 'ren' | 'guard' }
  | { kind: 'floor'; p: Point }
  | { kind: 'flight'; from: Point; to: Point; start: number; lands: number };
type Crossing = {
  id: Passage | 'service';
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
  liftPost = pt(6, 6),
  pedestal = pt(1, -1);
const liftWatchDuration = 6 * pace;
const caseImpact = 5;
export const passages = {
  tunnel: [pt(fixed.tunnel.x, fixed.tunnel.y + 1), pt(fixed.tunnel.x, fixed.tunnel.y - 1)],
  rail: [pt(4, 1), pt(3, 1)],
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
type Task = { p: Point; face: number; wait: number; title: string };
const pi = Math.PI;
const rackHeading = 1.9;
const rounds: Task[] = [
  { p: pt(4, 3), face: 0.43, wait: 3.3, title: 'Контролирует вход' },
  { p: pt(2, 3), face: pi, wait: 2.7, title: 'Проверяет дверь' },
  { p: pt(5, 4), face: 0.6, wait: 2.7, title: 'Смотрит на лифт' },
  { p: pt(5, 1), face: pi, wait: 4.7, title: 'Читает накладную' },
  { p: pt(4, 2), face: -1.9, wait: 2.9, title: 'Сверяет груз' },
  { p: pt(2, 4), face: -0.25, wait: 3.2, title: 'Проверяет проход' },
];
const dirs = [pt(0, -1), pt(-1, 0), pt(1, 0), pt(0, 1)];
// The vault, dispatch hall and projecting elevator share the same floor.
export const firstCell = -3,
  lastCell = 8;
export function onFloor({ x, y }: Point) {
  return (
    (x >= 1 && y >= 1 && x <= 7 && y <= 7) ||
    (x >= -2 && x <= 3 && y >= -2 && y <= 0) ||
    (x >= -1 && x <= 1 && y >= firstCell && y < -2) ||
    (x >= 6 && y >= 6 && x <= lastCell && y <= lastCell)
  );
}
export function clear(s: Game, p: Point) {
  return onFloor(p) && !same(p, s.barrel) && !same(p, s.cart) && !blocks.some((b) => same(b, p));
}

// Intersections with the stepped outer walls. Also used for the drawn cone,
// so neither a blink nor the guard's sight can cut across a recessed corner.
const rowSize = lastCell - firstCell + 1;
const outline = [
  pt(-2.5, -2.5),
  pt(-1.5, -2.5),
  pt(-1.5, -3.5),
  pt(1.5, -3.5),
  pt(1.5, -2.5),
  pt(3.5, -2.5),
  pt(3.5, 0.5),
  pt(7.5, 0.5),
  pt(7.5, 5.5),
  pt(8.5, 5.5),
  pt(8.5, 8.5),
  pt(5.5, 8.5),
  pt(5.5, 7.5),
  pt(0.5, 7.5),
  pt(0.5, 0.5),
  pt(-2.5, 0.5),
];
export function boundaryDistance(a: Point, dx: number, dy: number) {
  let nearest = Infinity;
  for (let i = 0; i < outline.length; i++) {
    const p = outline[i],
      q = outline[(i + 1) % outline.length];
    const vertical = p.x === q.x;
    const t = vertical ? (p.x - a.x) / dx : (p.y - a.y) / dy;
    if (!(t > 0 && t < nearest)) continue;
    const v = vertical ? a.y + t * dy : a.x + t * dx;
    const start = vertical ? p.y : p.x,
      end = vertical ? q.y : q.x;
    if (v >= Math.min(start, end) && v <= Math.max(start, end)) nearest = t;
  }
  return nearest;
}
function crossing(a: Point, b: Point, axis: 'x' | 'y', line: number) {
  const f = (line - a[axis]) / (b[axis] - a[axis]);
  const other = axis === 'x' ? 'y' : 'x';
  return f >= 0 && f <= 1 ? a[other] + (b[other] - a[other]) * f : Infinity;
}
// The drawn sector and the visibility test must agree even at the exact
// corner. Normalizing a diagonal ray can put x a few ulps past the edge.
export function wallAt(s: Game, x: number) {
  return x <= 3.5 + 1e-10 && (!s.open || Math.abs(x - 2) > 0.47 + 1e-10);
}
function wall(s: Game, a: Point, b: Point) {
  return wallAt(s, crossing(a, b, 'y', 2.5));
}
function passable(s: Game, from: Point, to: Point) {
  return clear(s, to) && !wall(s, from, to) && crossing(from, to, 'x', 3.5) >= 2.5;
}
export function path(s: Game, from: Point, to: Point) {
  if (!clear(s, to)) return;
  return findPath(from, to, (a, b) => passable(s, a, b));
}
function findPath(from: Point, to: Point, canStep: (a: Point, b: Point) => boolean) {
  const q = [{ p: from, steps: [] as Point[] }],
    seen = new Set([from.x + from.y * rowSize]);
  for (const { p, steps } of q) {
    if (same(p, to)) return steps;
    for (const d of dirs) {
      const t = pt(p.x + d.x, p.y + d.y),
        k = t.x + rowSize * t.y;
      if (seen.has(k) || !canStep(p, t)) continue;
      seen.add(k);
      q.push({ p: t, steps: [...steps, t] });
    }
  }
}
// The low railing stops walking but allows sight, magnetic retrieval and a jump.
export function ray(s: Game, a: Point, b: Point, ignore?: Point, sight = false) {
  if (b !== fixed.door && wall(s, a, b)) return false;
  if (
    boundaryDistance(a, b.x - a.x, b.y - a.y) < 1 - 1e-8 &&
    b !== fixed.light &&
    b !== fixed.locker &&
    b !== fixed.radio
  )
    return false;
  const length = dist(a, b);
  for (const o of obstacles(s, sight)) {
    if (o === ignore) continue;
    const f = Math.max(
      0,
      Math.min(1, ((b.x - a.x) * (o.x - a.x) + (b.y - a.y) * (o.y - a.y)) / (length * length || 1)),
    );
    if (Math.hypot(a.x + (b.x - a.x) * f - o.x, a.y + (b.y - a.y) * f - o.y) < 0.69) return false;
  }
  return true;
}
function advance(p: Point, q: Point, amount: number) {
  const f = Math.min(1, amount / (dist(p, q) || 1));
  return f === 1 ? q : pt(p.x + (q.x - p.x) * f, p.y + (q.y - p.y) * f);
}
export class Game {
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
    return this.parcel.kind === 'home' || this.parcel.kind === 'floor';
  }
  get caseBehindDoor() {
    return this.canPickUp && !this.open && !this.caseAcrossRail && vault(this.pos) !== vault(this.at('case'));
  }
  security: 'armed' | 'off' | 'alarm' = 'armed';
  hasCard = false;
  private theftTarget?: Point;
  get preparingTheft() {
    return !!this.theftTarget;
  }
  get canScanCard() {
    return this.hasCard && this.caseProtected && !this.doorLocked;
  }
  // The guard briefly has the pass in hand while checking the door.
  get cardCheck() {
    if (
      this.hasCard ||
      !this.caseProtected ||
      this.doorLocked ||
      this.open ||
      this.mode !== 'patrol' ||
      this.index !== 1 ||
      !this.wait ||
      !same(this.guard, threshold)
    )
      return 0;
    const elapsed = rounds[1].wait - this.wait;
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
      !this.caseProtected ||
      this.doorLocked ||
      this.mode === 'aim'
    )
      return false;
    const d = dist(this.guard, p);
    return (
      d >= 0.57 &&
      d <= reach &&
      Math.cos(angle(this.guard, p) - this.heading) <= -0.65 &&
      crossing(this.guard, p, 'x', 3.5) >= 2.5 &&
      ray(this, this.guard, p)
    );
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
      this.note(this.quiet ? 'Подойди ближе со спины' : 'Подкрадись со спины в режиме «Тихо»');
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
    this.note(
      same(this.guard, threshold)
        ? 'Карта у тебя. Дождись, пока он отойдёт'
        : 'Карта у тебя. Приложи её к двери 09',
    );
    return true;
  }
  private alarmAt = 0;
  get alarm() {
    return this.security === 'alarm';
  }
  get lockdownLeft() {
    return Math.max(0, 8 * pace - (this.time - this.alarmAt));
  }
  inRelay = false;
  relayOrder?: RelayAction;
  relayPressedAt = Infinity;
  get changingFloor() {
    return this.transit?.id === 'service';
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
    const t = this.descent;
    return -relayDepth * t * t * (3 - 2 * t);
  }
  get warehouseControls() {
    return !this.inRelay && !this.changingFloor;
  }
  // A diagnostic suspends only the beams. The pass and the relay still work.
  get caseProtected() {
    return this.security === 'armed' && this.parcel.kind === 'home';
  }
  diagnosticLeft = 0;
  get diagnosticSeconds() {
    return Math.max(0, Math.ceil(seconds(this.diagnosticLeft) - 1e-8));
  }
  get sensorsArmed() {
    return this.caseProtected && !this.diagnosticLeft;
  }
  get readingDispatch() {
    return this.effect?.item === 'computer' && !this.route.length && this.near('computer');
  }
  get dispatchReport() {
    if (this.alarm) return 'Тревога · Лифт заблокирован';
    if (this.parcel.kind !== 'home') return 'Ячейка пуста';
    if (this.diagnosticLeft)
      return this.doorLocked ? 'Лазеры отключены · Дверь заблокирована' : 'Забери кейс до включения лазеров';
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
    return this.caseProtected && this.barrel === barrelStop;
  }
  cartRattleUntil = 0;
  get rattlePhase() {
    return this.cartRattle / cartBeat;
  }
  get cartRattle() {
    return Math.max(0, this.cartRattleUntil - this.time);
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
    this.security = 'alarm';
    this.alarmAt = this.time;
    this.record('Тревога К-17');
    this.audio.push('siren');
    if (this.mode !== 'aim') this.assign('respond', round(this.pos));
    this.msg = '';
  }
  entryHintUntil = 0;
  private explainEntry() {
    this.note(
      this.doorLocked ? 'Дверь 09 заблокирована. Путь через перила' : 'Проход закрыт. Проверь дверь 09',
    );
    this.entryHintUntil = this.time + 5;
  }
  get canDrop() {
    return (
      !this.departing && this.cargo && !this.hidden && !this.route.length && !this.outcome && !this.queued
    );
  }
  get caseAcrossRail() {
    const farSide = otherSide('rail', this.pos);
    return !!farSide && this.parcel.kind === 'floor' && same(this.parcel.p, farSide);
  }
  doorLocked = false;
  private hatchInspection = 0;
  private aimingBelow = false;
  get hatchOpen() {
    return this.descent >= 1 / 3;
  }
  get checkingHatch() {
    return (
      this.mode === 'search' &&
      same(this.target, fixed.service) &&
      dist(this.guard, fixed.service) <= 1 &&
      this.hatchOpen
    );
  }
  // Sweep down the ladder and along the cable bank, then check the exit again.
  // The recess behind the bank is outside the light's reach.
  get flashlight() {
    if (this.aimingBelow && !this.warehouseControls) return this.target;
    if (this.mode !== 'sweep') return;
    const t = 1 - this.wait / sweepDuration;
    const travel = 1 - Math.cos(2 * pi * t);
    return pt(2 - Math.max(0, travel - 1), 7 - Math.min(1, travel));
  }
  get inBeam() {
    const light = this.flashlight;
    return !!light && (this.changingFloor || (this.inRelay && dist(light, this.pos) <= beamRadius));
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
  doorChanged = -1;
  missingReported = false;
  private dispatchAlert = false;
  cart = pt(3, 5);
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
  guard = rounds[0].p;
  heading = rackHeading;
  mode: Mode = 'patrol';
  index = 0;
  target = rounds[0].p;
  wait = rounds[0].wait;
  next?: Point;
  detected = 0;
  inSight = false;
  private rackLead?: Point;
  private cloakUntil = 0;
  get chanceReady() {
    return this.cloakUntil === 0 && this.loadout.includes('chance');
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
  pulse?: { p: Point; r: number; t: number };
  // An inaudible pulse still draws a ring, but cannot restart the guard's reaction.
  heardAt = -Infinity;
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
    kind: 'use' | 'blink' | 'magnet' | 'cart' | 'drop' | 'steal' | 'scan';
  };
  audio: Sound[] = [];
  constructor(
    public loadout: Mod[] = [],
    public armored = false,
  ) {
    this.armor = armored;
  }
  note(text: string) {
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
    if (id === 'barrel') return this.barrel;
    return id === 'cart' ? this.cart : fixed[id];
  }
  dropCase() {
    if (!this.canDrop) return false;
    this.parcel = { kind: 'floor', p: this.pos };
    this.effect = { item: 'case', p: this.pos, q: this.pos, t: this.time, kind: 'drop' };
    this.focus = undefined;
    this.record('Оставил кейс');
    this.audio.push('step');
    this.note('Кейс на полу. Коснись К-17, чтобы забрать');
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
        (this.mode === 'patrol' && [1, 3, 4].includes(this.index)))
    );
  }
  get range() {
    if (this.mode === 'report') return 1.15;
    return !this.power ? 3.2 : this.busy ? 2.45 : this.mode === 'aim' ? 6.6 : 5.25;
  }
  get spread() {
    return !this.power ? 0.39 : this.busy ? 0.48 : 0.78;
  }
  get checkingRack() {
    return (
      this.mode === 'patrol' &&
      this.index === 0 &&
      this.time < 1.65 &&
      this.wait > 0 &&
      same(this.guard, rounds[0].p)
    );
  }
  get status() {
    if (this.alarm && this.mode !== 'aim') return 'Тревога К-17 · Лифт заблокирован';
    if (this.checkingHatch) return this.doorLocked ? 'Снова проверяет люк' : 'Нашёл люк. Уйди от лестницы';
    if (this.mode === 'sweep') return this.inBeam ? 'Уйди из луча за щиток' : 'Проверяет лаз фонарём';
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
    return this.wait > 0 ? rounds[this.index].title : 'Патрулирует';
  }
  private facingPoint(p: Point, halfAngle: number) {
    return Math.cos(angle(this.guard, p) - this.heading) >= Math.cos(halfAngle);
  }
  sees(p: Point, ignoreCart = false, player = true) {
    return (
      dist(this.guard, p) <= this.range &&
      this.facingPoint(p, this.spread) &&
      ray(this, this.guard, p, ignoreCart ? this.cart : undefined, player)
    );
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
    return (this.quiet ? 1.94 : 3.35) * (this.cargo ? 0.82 : 1);
  }
  get recognitionTime() {
    if (this.mode === 'sweep' && !this.changingFloor) return this.quiet ? 1.06 : 0.85;
    const normal = this.quiet ? 0.61 : 0.36;
    // A face-to-face crossing is distinct from grazing the edge of the cone.
    const direct =
      this.warehouseControls &&
      dist(this.guard, this.pos) <= 1 &&
      this.facingPoint(this.pos, this.spread / 2);
    return direct ? normal / 2 : normal;
  }
  near(id: Item, p = this.pos) {
    if (!this.warehouseControls) return false;
    if (id === 'barrel') return this.canShiftBarrel && !same(p, barrelStop) && dist(p, this.barrel) === 1;
    if (id === 'service') return this.canService && same(p, fixed.service);
    if (id === 'case') {
      const q = this.at(id);
      return this.canPickUp && dist(p, q) <= 1.01 && !wall(this, p, q) && crossing(p, q, 'x', 3.5) >= 2.5;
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
        return this.canScanCard ? 'Приложить карту' : this.open ? 'Закрыть дверь' : 'Открыть дверь';
      case 'lift':
        return this.cargo ? 'Уехать' : 'Вызвать звонком';
      case 'radio':
        return this.radioAt ? 'Отменить таймер' : 'Завести на 4 с';
      case 'locker':
        return this.hidden ? 'Выйти из шкафа' : 'Спрятаться';
      case 'light':
        return this.power ? 'Погасить свет' : 'Включить свет';
      case 'computer':
        return this.caseProtected ? 'Диагностика · 8 с' : 'Открыть накладную';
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
  private changeFloor() {
    const to = relay.exit;
    this.transit = {
      id: 'service',
      up: this.inRelay,
      from: this.pos,
      to,
      t: this.time,
      duration: 2.45 * pace,
    };
    this.route = [to];
    this.facing = pi / 2;
    this.focus = undefined;
    this.audio.push('vent');
  }
  operateRelay(action: RelayAction, paused = false) {
    if (!this.inRelay || !this.go(relay[action], paused)) return;
    this.relayOrder = action;
  }
  private relayArrival() {
    const order = this.relayOrder;
    this.relayOrder = undefined;
    if (order === 'exit') this.changeFloor();
    if (order === 'button' && this.security === 'armed') {
      this.facing = -pi / 2;
      this.effect = { kind: 'use', item: 'service', p: this.pos, q: this.pos, t: this.time };
      this.security = 'off';
      this.diagnosticLeft = 0;
      this.relayPressedAt = this.time;
      this.record('Сигнализация отключена');
      this.audio.push('power');
      this.note('Датчики К-17 отключены');
    }
  }
  stop() {
    if (this.changingFloor) return;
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
  go(to: Point, paused = false) {
    if (this.locked || this.changingFloor) return false;
    if (this.waitingInside && (!clear(this, to) || !this.exitTowards(to))) return false;
    if (this.hidden) {
      this.leaveLocker(paused);
      // A tap on the backdrop or on scenery still brings Ren out.
      if (!clear(this, to)) return true;
    }
    const keep = this.prefix(paused);
    const from = keep.at(-1) ?? this.pos;
    const steps = this.inRelay ? findPath(from, to, (_, p) => relayFloor(p)) : path(this, from, to);
    if (!steps) {
      if (
        !this.inRelay &&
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
      Math.abs(dir) === 1 &&
      x >= 2 &&
      x <= 5 &&
      !(this.parcel.kind === 'floor' && same(this.parcel.p, pt(x, 5)))
    );
  }
  private pushDirection(from: Point, requested = 0) {
    // At either end of the rail, approach from a side that leaves room for the cart.
    const dx = this.cart.x - from.x;
    const dir = requested || Math.sign(dx) || (this.cart.x <= 3 ? 1 : -1);
    const x = this.cart.x + dir;
    return this.canRoll(dir) && !same(from, pt(x, 5)) ? dir : 0;
  }
  private canUseFrom(id: Item, from: Point, requested: number) {
    return this.near(id, from) && (id !== 'cart' || !!this.pushDirection(from, requested));
  }
  approach(id: Item, append = false, requested = 0) {
    if (
      !this.warehouseControls ||
      this.locked ||
      (id === 'barrel' && !this.canShiftBarrel) ||
      (id === 'service' && !this.canService)
    )
      return false;
    const keep = this.prefix(append);
    const from = keep.at(-1) ?? this.pos;
    let best: Point[] | undefined;
    for (let x = firstCell; x <= lastCell; x++)
      for (let y = firstCell; y <= lastCell; y++) {
        const p = pt(x, y);
        if (!clear(this, p) || !this.canUseFrom(id, p, requested)) continue;
        const steps = path(this, from, p);
        if (steps && (!best || steps.length < best.length)) best = steps;
      }
    if (!best) {
      if (!this.route.length && !this.queued) this.focus = id;
      if (id === 'cart') this.note('Конец рельса. Сдвинь платформу в другую сторону');
      else if (id === 'case' && this.queued?.id === 'rail' && this.parcel.kind === 'home')
        this.note('Коснись кейса после прыжка');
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
      !this.warehouseControls ||
      this.locked ||
      (id === 'barrel' && !this.canShiftBarrel) ||
      (id === 'service' && !this.canService) ||
      (id === 'case' && !this.canPickUp)
    )
      return;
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
      label: this.action(id) + (dir ? (dir > 0 ? ' ↘' : ' ↖') : ''),
    };
    if (id === 'cart' && !requested && this.route.length && !paused && this.mode !== 'aim')
      this.note('Свайп по платформе меняет направление толчка');
    if (!paused && !this.ascending && !this.route.length) this.onArrival();
  }
  private onArrival() {
    const order = this.queued;
    this.queued = undefined;
    if (!order) return;
    // A timer may have fired or a guard may have restored power en route.
    if (this.switched(order.id) !== order.state) {
      this.note('Состояние изменилось. Выбери действие заново');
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
  noise(p: Point, r: number) {
    this.pulse = { p, r, t: this.time };
    if (
      this.alarm ||
      this.mode === 'aim' ||
      this.mode === 'report' ||
      dist(p, this.guard) > r ||
      this.mode === 'repair' ||
      this.mode === 'recover' ||
      this.mode === 'returnCase'
    )
      return false;
    if (wall(this, p, this.guard) && dist(p, this.guard) > r * 0.42) return false;
    this.heardAt = this.time;
    this.assign('investigate', p);
    return true;
  }
  activate(mod: Mod) {
    if (
      !this.warehouseControls ||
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
      !this.bolt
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
      this.note('Бросай на свободный пол в прямой видимости');
      return false;
    }
    this.theftTarget = undefined;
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
    return (
      clear(this, p) &&
      dist(p, this.pos) > 0 &&
      dist(p, this.pos) <= 3.25 &&
      dist(this.guard, p) > 0.72 &&
      ray(this, this.pos, p)
    );
  }
  blink(p: Point) {
    if (!this.activate('blink') || !this.canBlink(p)) {
      this.note('Выбери подсвеченное место в прямой видимости');
      return false;
    }
    this.theftTarget = undefined;
    this.effect = { p: this.pos, q: p, t: this.time, kind: 'blink' };
    this.facing = angle(this.pos, p);
    this.pos = p;
    this.trail.push(p);
    this.ready.blink = this.time + 5;
    this.audio.push('vent');
    this.record('Скачок');
    this.msg = '';
    this.checkSensors();
    return true;
  }
  magnetic(id: Item) {
    if (id === 'door' && this.doorLocked) return false;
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
      !this.warehouseControls ||
      this.ascending ||
      this.locked ||
      this.route.length ||
      (this.hidden && id !== 'locker') ||
      (id === 'case' && !this.canPickUp)
    )
      return false;
    if (id === 'door' && this.doorLocked) {
      this.explainEntry();
      return false;
    }
    const p = this.at(id);
    if (magnet ? !this.activate('magnet') || !this.magnetic(id) : !this.near(id)) {
      this.note(magnet ? 'Магнит не достаёт или мешает стена' : 'Подойди ближе');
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
      const to = otherSide(id, this.pos)!;
      if (this.blocked(to) && id === 'rail') {
        this.note('Выход перекрыт охранником');
        return false;
      }
      const thrown = id === 'rail' && this.cargo;
      const loaded = this.cargo;
      if (thrown) {
        this.parcel = { kind: 'flight', from: this.pos, to, start: this.time, lands: this.time + 0.78 };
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
      if (
        dist(this.guard, barrelStop) < 0.94 ||
        (this.next && same(this.next, barrelStop)) ||
        (this.parcel.kind === 'floor' && same(this.parcel.p, barrelStop))
      ) {
        this.note('Бочку некуда сдвинуть');
        return false;
      }
      this.barrelMovedAt = this.time;
      sound = 'scrape';
      const masked = this.muffled(p);
      const heard = !masked && this.noise(p, 4.65);
      this.note(
        masked
          ? 'Грохот платформы заглушил скрежет'
          : heard
          ? 'Охранник услышал скрежет'
          : 'Бочка со скрежетом сдвинулась',
      );
    } else if (id === 'cart') {
      const x = p.x + (magnet ? Math.sign(this.pos.x - p.x) : Math.sign(dir));
      const dest = pt(x, 5);
      if (
        !this.canRoll(x - p.x) ||
        dist(this.pos, dest) < 0.85 ||
        dist(this.guard, dest) < 1 ||
        (this.next && same(this.next, dest))
      ) {
        this.note('Платформа упирается. Освободи рельс или смени сторону');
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
        );
      sound = 'cart';
    } else if (id === 'case') {
      this.checkSensors();
      this.parcel = { kind: 'ren' };
      sound = 'coin';
      if (!this.alarm)
        this.note(
          this.diagnosticLeft ? 'Кейс у тебя. Скоро охрана узнает о пропаже' : 'Кейс у тебя. Вернись в лифт',
        );
    } else if (id === 'door') {
      if (
        (Math.abs(this.guard.y - 2.5) < 0.48 && Math.abs(this.guard.x - 2) < 0.55) ||
        (this.next && crossing(this.guard, this.next, 'y', 2.5) === 2)
      ) {
        this.note('В проёме охранник');
        return false;
      }
      if (scan) {
        this.security = 'off';
        this.diagnosticLeft = 0;
        this.record('Карта · датчики К-17 отключены');
        this.note('Доступ разрешён. Датчики К-17 отключены');
      }
      if (!scan || !this.open) {
        this.open = !this.open;
        this.doorChanged = this.time;
      }
      if (!scan) this.noise(threshold, magnet ? 1.5 : 2.4);
    } else if (id === 'locker') {
      if (!this.hidden && (this.mode === 'aim' || (!this.cloakLeft && this.sees(this.pos)))) {
        this.note('Охранник видит тебя');
        return false;
      }
      this.hidden = !this.hidden;
      this.detected = 0;
    } else if (id === 'radio') {
      this.radioAt = this.radioAt ? 0 : this.time + 3;
      this.note(this.radioAt ? 'Музыка через 4 с. Уходи от радио' : 'Таймер отменён');
    } else if (id === 'computer') {
      if (this.diagnosticLeft) return false;
      if (this.sensorsArmed) {
        this.diagnosticLeft = diagnosticDuration;
        this.note('Лазеры отключены на 8 с');
      }
      sound = 'terminal';
    } else if (id === 'light') {
      this.power = !this.power;
      this.note(
        this.power
          ? 'Свет включён'
          : this.mode === 'aim' || this.mode === 'report' || this.mode === 'returnCase'
          ? 'Свет погашен'
          : 'Свет погашен. Охранник идёт к щитку',
      );
      if (!this.power && this.mode !== 'aim' && this.mode !== 'report' && this.mode !== 'returnCase')
        this.assign('repair', pt(7, 1), 1.2);
      if (this.power && this.mode === 'repair') this.resume();
    } else if (this.cargo) {
      if (this.mode === 'aim' || this.detected > 0) {
        this.note('Сначала уйди из поля зрения');
        return false;
      }
      if (this.alarm) {
        this.note('Тревога К-17. Лифт заблокирован');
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
    if (this.parcel.kind === 'guard') this.assign('returnCase', pedestal);
    else if (!this.power) this.assign('repair', pt(7, 1));
    else this.assign('patrol', rounds[this.index].p);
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
  private see(dt: number) {
    // Cover on the lift is physical. A guard who flanks the stack can see
    // a stationary player, including one who hasn't given a move order.
    const exposed = !this.cloakLeft && !this.hidden;
    const inHall =
      exposed &&
      !this.searchingBelow &&
      !this.inRelay &&
      !(
        this.transit &&
        this.transit.id !== 'rail' &&
        this.crossingProgress > tunnelCover.start &&
        this.crossingProgress < tunnelCover.end
      );
    const distance = dist(this.guard, this.pos);
    const visible = this.searchingBelow ? exposed && this.inBeam : inHall && this.sees(this.pos);
    // Bumping into the guard can give Ren away from behind. Proximity alone cannot.
    const contact = inHall && distance < 0.57 && ray(this, this.guard, this.pos);
    this.inSight = visible;
    const lead = this.rackLead;
    this.rackLead = undefined;
    if (this.mode !== 'aim') {
      this.detected = Math.min(
        1,
        Math.max(0, this.detected + (visible ? dt / this.recognitionTime : -dt * 0.82)),
      );
      if (contact || this.detected >= 1 || (visible && this.warehouseControls && distance < 0.75)) {
        // Intercept the first lock before an alarm or a shot. The guard
        // checks the last real sighting and still hears the player's steps.
        if (this.chanceReady) {
          this.cloakUntil = this.time + cloakDuration;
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
          this.assign('respond', round(this.pos));
          return;
        }
        this.audio.push('radio');
      }
      // Never track a hidden player. Check the predicted exit or report in place.
      if (lead && !this.alarm && !this.cloakLeft) this.assign('checkExit', lead);
      else if (lostAim) {
        this.assign('report', this.guard, 2.8);
        this.note('Контакт потерян. Есть время уйти');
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
      this.note('Броня разбита! Уходи за укрытие');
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
  private guardDoor(open: boolean) {
    this.open = open;
    this.doorChanged = this.time;
    this.audio.push('power');
  }
  private inspectRoom() {
    if (this.mode === 'report' || this.mode === 'repair' || this.mode === 'returnCase') return;
    if (this.mode === 'recover') {
      if (this.parcel.kind !== 'floor' || !same(this.parcel.p, this.target))
        this.assign('search', this.guard, 1.3);
      return;
    }
    if (this.parcel.kind === 'floor' && this.sees(this.parcel.p, false, false)) {
      this.assign('recover', this.parcel.p);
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
      this.open &&
      !vault(this.guard) &&
      dist(this.guard, fixed.door) < 3.3 &&
      this.sees(fixed.door, false, false)
    ) {
      this.assign('checkDoor', inside);
    }
  }
  private patrol(dt: number) {
    const turn = (target: number) => {
      const d = target - this.heading;
      this.heading += Math.max(-dt * 5, Math.min(dt * 5, Math.atan2(Math.sin(d), Math.cos(d))));
    };
    if (this.mode === 'aim') {
      // Freeze even mid-step. Keep next so the search resumes on the grid.
      turn(angle(this.guard, this.searchingBelow ? fixed.service : this.pos));
      return;
    }
    if (this.alarm) this.assign('respond', round(this.pos));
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
      this.index === 4 &&
      this.wait > 2 &&
      this.wait < 2.5 &&
      this.power &&
      !this.diagnosticLeft &&
      this.parcel.kind !== 'home' &&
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
        if (!this.doorLocked) {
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
        this.wait = Math.max(0, this.wait - dt);
      if (this.mode === 'patrol' || this.mode === 'intercept')
        turn(this.checkingRack ? rackHeading : rounds[this.index].face);
      else if (this.mode === 'watchLift')
        turn(-0.75 * pi + 0.85 * Math.cos((2 * pi * this.wait) / liftWatchDuration));
      else if (this.mode === 'inspect' || this.mode === 'checkExit') turn(angle(this.guard, this.target));
      else if (this.guardingHatch)
        turn(angle(this.guard, fixed.service) + ((this.flashlight?.x ?? 2) - 2) * 0.44);
      else if (this.mode === 'search') this.heading += dt * 1.65;
      else if (this.mode === 'repair') turn(pi);
      else if (this.mode === 'seal') turn(pi);
      else if (this.mode === 'checkDoor' || this.mode === 'returnCase') turn(angle(this.guard, fixed.case));
      if (!this.wait) {
        if (this.mode === 'patrol') {
          this.index = (this.index + 1) % rounds.length;
          this.resume();
        } else if (this.mode === 'checkDoor') this.assign('seal', threshold);
        else if (this.mode === 'seal') {
          if (!this.inRelay && this.pos.x === 2 && this.pos.y > 2 && this.pos.y < 3) this.wait = 0.15;
          else {
            this.guardDoor(false);
            this.resume();
          }
        } else if (this.mode === 'recover') {
          this.parcel = { kind: 'guard' };
          if (this.focus === 'case') this.focus = undefined;
          if (this.queued?.id === 'case') this.queued = undefined;
          this.audio.push('coin');
          this.note('Охранник забрал К-17 и несёт его обратно');
          this.assign('returnCase', pedestal);
        } else if (this.mode === 'returnCase') {
          this.parcel = { kind: 'home' };
          this.missingReported = false;
          this.dispatchAlert = false;
          this.audio.push('step');
          this.note('К-17 снова в хранилище');
          this.assign('seal', threshold);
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
        if (this.mode === 'respond') turn(angle(this.guard, this.pos));
        else if (this.mode === 'intercept' && this.dispatchAlert && same(this.guard, liftPost))
          this.assign('watchLift', liftPost, liftWatchDuration);
        else if (this.mode === 'checkExit' && same(this.guard, goal)) this.wait = 3.6 * pace;
        else if (this.mode === 'checkDoor') this.wait = 2.2;
        else if (this.mode === 'seal') this.wait = 0.72;
        else if (this.mode === 'recover' && same(this.guard, goal)) this.wait = 0.95;
        else if (this.mode === 'returnCase' && same(this.guard, goal)) this.wait = 0.8;
        else if (this.mode === 'patrol') this.wait = rounds[this.index].wait;
        else if (this.mode === 'repair') this.wait = 3.6;
        else if (this.mode === 'investigate' && same(goal, this.cart) && dist(this.guard, goal) === 1)
          this.assign('inspect', goal, 4);
        else this.assign('search', this.guard, 3.8);
        return;
      }
    }
    turn(angle(this.guard, this.next));
    this.guard = advance(
      this.guard,
      this.next,
      dt *
        (this.mode === 'respond' ? 3.92 : this.mode === 'patrol' || this.mode === 'returnCase' ? 1.36 : 2.14),
    );
    if (same(this.guard, this.next)) this.next = undefined;
  }
  holdTunnel() {
    const tr = this.transit;
    if (tr?.id !== 'tunnel' || this.crossingProgress >= tunnelCover.end) return;
    this.stop();
    tr.hold = true;
  }
  private blocked(p: Point) {
    return dist(p, this.guard) < 0.8 || !!(this.next && same(this.next, p));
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
      this.note('У выхода охранник. Можно выждать или развернуться');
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
      if ((tr.hold && t >= 0.5) || (t >= 0.68 && t < tunnelCover.end && this.blocked(to))) {
        t = Math.min(t, 0.8);
        tr.heldAt = tr.t + t * tr.duration;
        this.stop();
        if (!tr.hold) this.note('У выхода охранник. Рэн затаился');
      }
    }
    if (id === 'service') {
      if (Math.floor(t * 12) > Math.floor(((before - tr.t) / tr.duration) * 12) && t > 0.1 && t < 0.95)
        this.audio.push('step');
      if (t >= 0.5) {
        this.inRelay = !tr.up;
        this.pos = to;
      }
      if (t >= 1) {
        this.route = this.inRelay ? [pt(2, 6)] : [];
        this.transit = undefined;
        this.audio.push('step');
      }
      return;
    }
    this.pos = advance(from, to, dist(from, to) * t * t * (3 - 2 * t));
    if (t < 1) return;
    this.pos = to;
    this.route.shift();
    this.trail.push(to);
    this.transit = undefined;
    this.audio.push('step');
    if (id === 'rail' && this.noise(to, this.passageNoise(id))) this.note('Охранник услышал приземление');
    if (id === 'rail' && this.parcel.kind === 'floor' && same(this.parcel.p, to)) {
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
    if (this.diagnosticLeft) {
      const previous = this.diagnosticSeconds;
      this.diagnosticLeft = Math.max(0, this.diagnosticLeft - dt);
      if (this.diagnosticLeft < 1e-8) {
        this.diagnosticLeft = 0;
        if (this.parcel.kind === 'home') {
          this.audio.push('terminal');
          this.note('Лазеры К-17 снова активны');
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
      this.parcel = { kind: 'floor', p };
      this.audio.push('impact');
      if (this.noise(p, caseImpact)) this.note('Охранник услышал удар кейса');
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
    } else if (this.route.length) {
      const q = this.route[0];
      const doorOrder = this.queued?.id === 'door';
      const deskOrder = this.queued?.id === 'computer' && this.route.length === 1;
      // Stop short of an occupied destination. A path through the patrol
      // or a guard walking into Ren still causes physical contact.
      if (
        this.quiet &&
        !this.inRelay &&
        !this.danger &&
        dist(q, this.guard) < 0.8 &&
        same(this.pos, round(this.pos)) &&
        (doorOrder || deskOrder || (!this.queued && this.route.length === 1 && this.behindGuard))
      ) {
        this.stop();
        if (doorOrder) this.note('Охранник у двери. Дай ему отойти');
        if (deskOrder) this.note('Охранник за компьютером');
      } else if (!this.inRelay && !passable(this, this.pos, q)) {
        this.route = [];
        this.stop();
        this.note('Проход закрылся. Выбери другой путь');
      } else {
        this.facing = angle(this.pos, q);
        this.pos = advance(this.pos, q, dt * this.walkSpeed);
        if (same(this.pos, q)) {
          this.route.shift();
          if (!this.inRelay) this.trail.push(q);
          this.audio.push('step');
          if (!this.inRelay && !this.quiet && !this.muffled(q)) this.noise(q, q.y === 5 ? 3.3 : 1.75);
        }
      }
    }
    if (this.inRelay && !this.route.length && this.relayOrder) this.relayArrival();
    this.checkSensors();
    if (this.alarm && this.lockdownLeft <= 0) {
      this.outcome = 'lost';
      this.reason = 'Сработала полная блокировка склада';
      return;
    }
    this.see(dt);
    if (this.outcome) return;
    if (this.queued && !this.route.length) this.onArrival();
    if (!this.locked) this.patrol(dt);
    if (!this.locked) this.checkTheft();
  }
  // Forecast the patrol if Ren stays out of sight. Delayed noises still fire.
  forecast() {
    const future = Object.assign(new Game(), this, {
      audio: [],
      used: new Set(this.used),
      route: [],
      queued: undefined,
      transit: undefined,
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
