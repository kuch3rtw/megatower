import { warehouseRoute, receivingRoute } from './patrol';
import { bay as receivingLayout, hall, crossing, RoomLayout } from './rooms';
import architecture from './architecture.json';

export type Outcome = '' | 'lost' | 'won';

// Patrol and player share the same floor, doors and sight lines.
export type Point = { readonly x: number; readonly y: number };
export const pt = (x: number, y: number) => ({ x, y });
// Keep patrol, gestures and exposures on one clock. HUD durations use
// wall seconds at normal play speed.
export const pace = 0.75;
export const diagnosticDuration = 8 * pace;
export const rideDuration = 1.7 * pace;
export const seconds = (duration: number) => duration / pace;
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const angle = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.y - a.y);
export const round = (p: Point) => pt(Math.round(p.x), Math.round(p.y));
export const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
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
  case: architecture.warehouse.caseStand,
  service: architecture.duct.warehouse,
  door: pt(2, 2.5),
  light: pt(7, 0),
  computer: pt(5, 0),
  radio: pt(0, 6),
  locker: pt(0, 4),
  lift: pt(7, 7),
  tunnel: pt(architecture.rooms.hall.high[2][0], architecture.rooms.hall.high[2][2]),
  rail: hall.rail!.jump,
};
export const sensorRadius = architecture.warehouse.sensors.radius;
// Normalized interval beneath the rack, shared by visibility and the crawl pose.
export const tunnelCover = { start: 0.18, end: 0.82 } as const;
// Both floors share the same horizontal coordinates. Fourteen ladder rungs separate them.
export const relayDepth = architecture.duct.depth;
export const { receivingOrigin, portal, duct } = architecture;
// B1 uses warehouse world coordinates. Both shafts sit directly below their hatches.
export const farHatch = pt(duct.bay.x + receivingOrigin.x, duct.bay.y + receivingOrigin.y);
export const relay = {
  exit: fixed.service, duct: farHatch, ...duct.stations,
};
export const ventilation = new RoomLayout({
  floor: duct.floor,
  high: [], low: [], stock: [], coverShape: 'square',
});
// The walk grid stays discrete. Sample the swept elbow for the actual
// position and tangent, including turns back in the middle of the bend.
export function ductTurn(p: Point) {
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
export const sweepDuration = 5.2 * pace;
export const beamRadius = 0.74;
export type RelayAction = keyof typeof relay;
export const liftDrop = 2.54;
// The dispatch counter occupies the row between the two walkable landings.
export const { warehouse } = architecture;
export const receivingDoor = {
  hall: pt(portal.x, portal.y + .5),
  room: pt(portal.x - receivingOrigin.x, warehouse.hallBack - receivingOrigin.y - .5),
};
export const doorWalkSpeed = 2.1;
export const stride = receivingDoor.hall.y - receivingOrigin.y - receivingDoor.room.y;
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
export function thresholdStep(entering: boolean, remaining: number, duration: number) {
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
export const receivingStep = (a: Point, b: Point) => receivingLayout.canStep(a, b);
export function receivingRay(a: Point, b: Point) {
  return bayLine(a, b, true);
}
export const barrelStop = pt(fixed.service.x - 1, fixed.service.y);
export const cartBeat = 0.85 * pace;
export const rattleDuration = 5 * pace;
export const blocks = hall.blocks;
export type NavigationState = { readonly props: { readonly cart: Point; readonly barrel: Point }; readonly vault: { readonly open: boolean } };
type SightState = NavigationState & { readonly player: { readonly quiet: boolean } };

// A crouch changes the guard's sight line, never collisions or implant range.
export function obstacles(s: SightState, sight: boolean) {
  return sight && !s.player.quiet ? hall.high : [...blocks, s.props.cart, s.props.barrel];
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
export type CaseState =
  | { kind: 'home' | 'ren' | 'guard' }
  | { kind: 'floor'; p: Point; receiving?: boolean }
  | { kind: 'flight'; receiving?: boolean; from: Point; to: Point; start: number; lands: number };
export type Crossing = {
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
export const threshold = pt(2, 3),
  inside = pt(2, 2),
  inspectionPoint = pt(2, 1),
  liftPost = pt(6, 6),
  pedestal = pt(1, -1);
export const liftWatchDuration = 6 * pace;
export const caseImpact = 5;
export const passages = {
  tunnel: [pt(fixed.tunnel.x, fixed.tunnel.y + 1), pt(fixed.tunnel.x, fixed.tunnel.y - 1)],
  rail: hall.rail!.landings,
};
export type Passage = keyof typeof passages;
export function otherSide(id: Passage, p: Point) {
  const [a, b] = passages[id];
  return same(a, p) ? b : same(b, p) ? a : undefined;
}
export type Mode =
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
export const pi = Math.PI;
export const rackHeading = 1.9;
export const entrance = warehouseRoute.stops[warehouseRoute.index('entrance')];
export const circuit = receivingRoute(receivingDoor, machines.belt.at, spareCard, cardMount.p);
export const firstCell = hall.min, lastCell = hall.max;
export const onFloor = (p: Point) => hall.contains(p);
export const movingProp = (s: NavigationState, p: Point) => same(p, s.props.barrel) || same(p, s.props.cart);
export const clear = (s: NavigationState, p: Point) => hall.open(p) && !movingProp(s, p);
export const boundaryDistance = (a: Point, dx: number, dy: number) => hall.boundary(a, dx, dy);
// The drawn sector and the visibility test must agree even at the exact
// corner. Normalizing a diagonal ray can put x a few ulps past the edge.
export function wallAt(s: NavigationState, x: number) {
  return x <= 3.5 + 1e-10 && (!s.vault.open || Math.abs(x - 2) > 0.47 + 1e-10);
}
export function wall(s: NavigationState, a: Point, b: Point) {
  return wallAt(s, crossing(a, b, 'y', 2.5));
}
export function passable(s: NavigationState, from: Point, to: Point) {
  return hall.canStep(from, to) && !movingProp(s, to) && !wall(s, from, to);
}
export function path(s: NavigationState, from: Point, to: Point, occupied?: Point) {
  if (movingProp(s, to)) return;
  return hall.route(from, to, (a,b) => movingProp(s, b) || wall(s, a, b) || (!!occupied && dist(occupied, b) < .57));
}
// Aiming at hardware mounted just beyond a wall is allowed. The same
// physical cover still applies between the runner and that control.
export function ray(s: SightState, a: Point, b: Point, ignore?: Point, sight = false) {
  if (b !== fixed.door && wall(s, a, b)) return false;
  const walls = b !== fixed.light && b !== fixed.locker && b !== fixed.radio;
  const d = dist(a,b);
  if (!d) return true;
  return hall.distance(a, (b.x-a.x)/d, (b.y-a.y)/d, obstacles(s, sight), ignore, walls) >= d - 1e-8;
}
export function advance(p: Point, q: Point, amount: number) {
  const f = Math.min(1, amount / (dist(p, q) || 1));
  return f === 1 ? q : pt(p.x + (q.x - p.x) * f, p.y + (q.y - p.y) * f);
}
// Every pursuer owns a separate last sighting and finishes grid edges even
// when the target disappears mid-step. All durations use the simulation clock.
export const reactionTime = .65 * pace;
export const gripTime = .2 * pace;
export const checkTime = 1.6 * pace;
export function bayLine(a: Point, p: Point, solid = false) {
  const d = dist(a, p);
  if (!d) return true;
  return receivingLayout.distance(a, (p.x-a.x)/d, (p.y-a.y)/d, solid ? receivingLayout.blocks : receivingLayout.high) >= d - 1e-8;
}
