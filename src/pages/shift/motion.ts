import {
  type Guard, angle, dist, fixed, ductPosition, tunnelCover, type Game, type Point,
} from '../../entities/shift';
import { add, cross, mul, unit, type Vec } from './vectors';

const { sin, cos, PI } = Math;
const tau = 2 * PI;
const up: Vec = [0, 0, 1],
  right: Vec = [1, 0, 0];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix = (a: Vec, b: Vec, t: number): Vec => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];
const sub = (a: Vec, b: Vec) => add(a, mul(b, -1));
const limit = (a: number, m: number) => Math.max(-m, Math.min(m, a));
const diff = (a: number, b: number) => Math.atan2(sin(a - b), cos(a - b));
function ease(t: number) {
  t = Math.min(1, Math.max(0, t));
  return t * t * (3 - 2 * t);
}
const beat = (t: number, start: number, end: number, ramp = 0.32) =>
  ease((t - start) / ramp) * ease((end - t) / ramp);
const tilt = (angle: number): Vec => [0, sin(angle), cos(angle)];
// Solve a two-link chain in the plane selected by the elbow/knee pole.
function joint(a: Vec, b: Vec, pole: Vec, length: number) {
  const d = sub(b, a),
    axis = unit(d);
  const perpendicular = unit(cross(cross(axis, pole), axis));
  const reach = Math.hypot(...d) / 2;
  return add(mix(a, b, 0.5), mul(perpendicular, Math.sqrt(Math.max(0, length * length - reach * reach))));
}
const facing = (s: number): Vec => [cos(s), -sin(s), 0];

// Local centimetres. Swing out around the left hip before reaching the reader.
export function badgeOffset(check: number, hip: Vec = [0, 0, 90.5]): Vec {
  const f = ease(check);
  const p = mix(add(hip, [-15, -18, 4]), [-53, 24, 142], f);
  p[0] -= 16 * sin(PI * f);
  return p;
}

// One controller per actor. No time advances on pause. All distances in cm in
// the local frame (forward = +Y), converted to floor coordinates by the shader.
export class Motion {
  readonly bones = new Float32Array(26 * 16);
  yaw = 0;
  private owner?: Game;
  private last = 0;
  private lastPoint?: Point;
  private phase = 0;
  private moving = 0;
  private crouch = 0;
  private lean = 0;
  private look = 0;
  private idleSince = 0;
  private state = '';
  private changed = 0;
  private wrists: Vec[] = [];
  private lastPower = true;
  private flash = -10;
  private scanner = 0;
  private lap = 0;
  private stepLift = 0;

  constructor(readonly watch: boolean) {}
  private bind(id: number, p: Vec, z: Vec = up, lateral: Vec = right) {
    const y = unit(cross(z, lateral)),
      x = cross(y, z);
    this.bones.set([...x, 0, ...y, 0, ...z, 0, ...p, 1], 16 * id);
  }
  private segment(id: number, a: Vec, b: Vec, len: number) {
    const delta = sub(a, b),
      axis = unit(delta);
    // Transport the local X axis along the shortest rotation from the bind
    // pose. Switching reference axes mid-swing makes the bracers flip.
    const lateral: Vec = axis[2] > -0.999 ? sub(right, mul(add(axis, up), axis[0] / (1 + axis[2]))) : right;
    this.bind(id, a, axis, lateral);
    const stretch = Math.hypot(...delta) / len;
    for (let i = 8; i < 11; i++) this.bones[id * 16 + i] *= stretch;
  }
  update(g: Game, previewTime = 0, npc: Guard | undefined = this.watch ? g.patrolGuard : undefined,
    duct?: {drop:number; height:number; crawl:number; stroke:number},
    seat?: {sit:number; height:number; desk:boolean; crouch:number; reach:number; slide:number; door:number}) {
    const attendant = !!npc && npc === g.watch;
    const isPatrol = npc === g.patrolGuard;
    const pursuit = npc?.pursuit;
    const card = npc?.badgeLift(g) ?? 0;
    const guard = this.watch,
      t = g.started ? g.lift.animationTime : previewTime,
      p = npc?.pos ?? (g.ventilation.inside ? ductPosition(g.player.pos) : g.door10.doorwayPosition);
    const init = this.owner !== g || t < this.last || t - this.last > 0.45;
    const dt = init ? 0 : t - this.last;
    const damping = (speed: number) => (init ? 1 : 1 - Math.exp(-dt * speed));
    const d = !init && this.lastPoint ? dist(p, this.lastPoint) : 0;
    this.owner = g;
    this.last = t;
    this.lastPoint = p;
    const mode = isPatrol ? g.patrol.mode : npc?.sound ? 'investigate' : npc ? 'duty' : '';
    const wait = !!npc && (npc.wait > 0 || (attendant && g.watch!.talking));
    const aim = mode === 'aim',
      report = mode === 'report';
    const walking = guard
      ? !g.lift.departing && !wait && !aim && !report && ((isPatrol && !!g.patrol.next) || d > 0)
      : !g.lift.ascending && (!!g.player.route.length || g.door10.progress < 1) && !g.passages.transit;
    const state = guard ? mode + npc!.step + (wait ? 'stop' : 'walk') : '';
    if (init) this.lap = 0;
    else if (npc && npc.step === 0 && wait && this.state !== state) this.lap++;
    if (init || this.state !== state) {
      this.state = state;
      this.changed = init ? 0 : t;
    }
    const elapsed = t - this.changed;
    if (init || walking || (!guard && (g.passages.transit || g.player.hidden))) this.idleSince = t;
    if (init) {
      this.phase = 0;
      this.flash = -10;
    }
    if (!init && this.lastPower !== g.props.power) this.flash = t;
    this.lastPower = g.props.power;
    const startled = beat(t - this.flash, 0, 0.91, 0.14);
    const e = g.events.effect,
      age = e ? t - e.t : 100;
    const repair = e?.item === 'service' && g.ventilation.inside;
    const using = !guard && e && e.kind !== 'blink' ? beat(age, 0, repair ? .88 : .61, .22) : 0;
    const lifting = e?.item === 'case' && age < (e.kind === 'magnet' ? 0.46 : 0.49);
    const carried = guard ? isPatrol && g.cargo.parcel.kind === 'guard' : g.cargo.carried && !lifting;
    const crossing = !guard && g.passages.transit && !g.passages.beforeVault;
    const f = g.passages.progress;
    const vault = crossing && g.passages.transit?.id === 'rail' ? sin(PI * f) : 0;
    const climb = duct ? beat(duct.drop,0,1,.135) : crossing && g.ventilation.changingFloor ? beat(g.ventilation.descent, 0, 1, 0.135) : 0;
    const rung = (duct?.height ?? g.ventilation.ladderHeight) / 0.309;
    // Drop the hips before extending the legs. Reverse the transfer at the
    // exit, keeping the chest low until Ren clears the far edge of cover.
    const tunnel = crossing && g.passages.transit?.id === 'tunnel';
    const edge = duct?.crawl ?? (tunnel ? Math.min(f / tunnelCover.start, (1 - f) / (1 - tunnelCover.end)) : 0);
    const duck = ease(edge / 0.64);
    const crawl = ease((edge - 0.24) / 0.76);
    const brace = ease(edge / 0.55);
    const toss = !guard && g.cargo.parcel.kind === 'flight' ? beat(t - g.cargo.parcel.start, 0, 0.58, 0.16) : 0;
    const bolt = !guard && g.equipment.bolt ? beat(t - g.equipment.bolt.launched, 0, 0.46, 0.15) : 0;
    const fired = g.aim.fired ? beat(t - g.aim.fired.t, 0, 0.34, 0.06) : 0;
    const quiet = !guard && !seat && (g.ventilation.changingFloor
      ? g.ventilation.descent > .8 || (g.player.quiet && g.ventilation.descent < .12)
      : g.player.quiet || g.ventilation.inside);
    const turn = npc?.heading ?? g.player.facing;
    const delta = diff(turn, this.yaw);
    this.yaw = init ? turn : this.yaw + delta * damping(guard && !aim ? 11 : 21);
    const yawLag = diff(turn, this.yaw);
    this.moving = lerp(this.moving, Number(walking), damping(walking ? 20 : 15));
    this.crouch = lerp(this.crouch, Number(quiet), damping(12));
    const move = this.moving,
      low = this.crouch;
    // A stride includes a left and a right contact. During the support phase
    // the foot moves back linearly at the speed of the ground.
    const running = mode === 'respond' || !!pursuit;
    const stride = guard ? (running ? 1.84 : 1.38) : lerp(1.7, 1.26, low);
    if (walking && d < 0.65) this.phase = (this.phase + d / stride) % 1;
    const cycle = tau * this.phase,
      weight = sin(cycle),
      swing = cos(cycle);
    const breath = sin(t * (guard ? 2.45 : 2.86)) + 0.24 * sin(t * 4.62);
    const idle = (t - this.idleSince) % 14.7;
    const second = Math.floor((t - this.idleSince) / 14.7) % 2 === 1;
    const rest = (1 - move) * (1 - crawl) * (1 - vault) * (1 - using);
    const wary = npc ? ease(npc.suspicion * 2) : Number(g.patrolGuard.visible);
    // Guard duties follow patrol stops. Gesture envelopes release before departure.
    const duty = wait ? ease(elapsed / 0.34) * ease((npc?.wait ?? 0) / 0.38) : 0;
    const activity = npc && (mode === 'patrol' || mode === 'duty') && !npc.pursuit ? npc.stop.activity : undefined;
    const tablet = activity === 'tablet' ? duty : 0;
    this.scanner = lerp(this.scanner, tablet, damping(17));
    const check = activity === 'inspect' || mode === 'inspect' || mode === 'checkDoor' ? duty : 0;
    const panel = mode === 'repair' || mode === 'seal' ? duty : 0;
    const scan = (mode === 'search' && !g.hatch.checkingHatch) || mode === 'investigate';
    const guarding = mode === 'watchLift' ? duty : 0;
    const heard = mode === 'investigate' ? beat(t - npc!.heardAt, 0, 0.58, 0.12) : 0;
    // A short dispatch still needs a distinct contact and release at the headset.
    const radio = isPatrol && g.patrol.onRadio ? ease(elapsed / 0.13) * ease(g.patrolGuard.wait / 0.14) : 0;
    const alternate = this.lap % 2 === 1;
    const visor =
      activity === (alternate ? 'strap' : 'visor')
        ? beat(g.started ? elapsed : t % 8.5, 0.5, 2.7, 0.58) * duty
        : 0;
    const strap = activity === (alternate ? 'visor' : 'strap') ? beat(elapsed, 0.1, 2.3, 0.46) * duty : 0;
    const stretch = activity === 'stretch' ? beat(elapsed, 0.14, 2.96, 0.6) * duty : 0;
    const sweep = mode === 'sweep' ? duty : aim && g.hatch.searchingBelow ? 1 : 0;
    const stoop = mode === 'recover' ? duty : sweep * 0.92;
    const place = mode === 'returnCase' ? duty : 0;
    const safe =
      !guard && !g.vision.danger && !g.passages.transit && (!g.equipment.bolt || t > g.equipment.bolt.lands + 1) && age > 1 && !g.player.hidden;
    const wrist =
      safe && !carried ? rest * (second ? beat(idle, 9.95, 12.25, 0.62) : beat(idle, 3.8, 6.45, 0.65)) : 0;
    const collar = safe ? rest * (second ? beat(idle, 4.1, 5.9, 0.52) : beat(idle, 10, 11.9, 0.52)) : 0;
    const glance = safe ? rest * (beat(idle, 1.05, 3, 0.54) + beat(idle, 7.3, 9.3, 0.51)) : 0;
    if (!guard) {
      const lookAround =
        limit(diff(angle(p, g.patrolGuard.pos), this.yaw), 0.88) * glance +
        0.17 * sin(t * 1.6) * rest -
        0.31 * wrist -
        0.45 * startled;
      this.look = lerp(this.look, limit(yawLag * 0.85 + lookAround, 1), damping(13));
    }
    const pickup = !guard && e?.item === 'case' && e.q !== fixed.case ? using : 0;
    const bent = stoop + pickup + (e?.item === 'barrel' ? 0.31 * using : 0);
    const leanTarget =
      (guard ? 0.025 : 0.04) +
      low * 0.62 +
      move * (guard ? (running ? 0.25 : 0.04) : 0.12 - 0.05 * low) +
      0.07 * wary +
      0.5 * check +
      0.24 * tablet +
      0.1 * radio +
      0.18 * heard +
      0.12 * guarding +
      0.19 * panel +
      0.25 * using +
      0.68 * bent +
      0.13 * place +
      0.14 * toss -
      0.17 * fired;
    this.lean = lerp(this.lean, leanTarget, damping(17));
    let lean = lerp(lerp(lerp(this.lean, 0.96, vault), 0.98, duck), 1.33, crawl);
    // The pelvis tracks the planted leg. Rise as the supporting ankle
    // passes beneath the hip and settle at heel strike, even in quiet mode.
    const sway = rest * (guard ? 2 : 2.5) * sin(t * 1.18) - move * weight * 1.65;
    const reach = (stride * 0.25) / 0.0119;
    const supportOffset = (1 - 4 * (this.phase % 0.5)) * reach;
    // The supporting hip changes sides every half-cycle.
    const travel = supportOffset - 3 * cos(tau * (this.phase % 0.5));
    const standing = (guard ? 90.5 : 90) + breath * 0.45;
    const walkingHeight = 11.5 + Math.sqrt(79.35 ** 2 - travel ** 2);
    const height =
      lerp(standing, walkingHeight, move) -
      2 * stretch -
      37 * low -
      11 * climb -
      28 * bent -
      27 * vault -
      6 * check -
      6 * startled -
      8 * heard;
    const hip: Vec = [
      sway,
      lerp(-11 * low - 6 * bent - 7 * climb, -16, duck) + 12 * crawl,
      lerp(lerp(height, 46, duck), 28, crawl),
    ];
    if (seat) {
      hip[2] = lerp(hip[2], seat.height/.0119+9, seat.sit);
      hip[2] -= seat.crouch*39+seat.reach*15;
      hip[1] -= seat.crouch*9;
      lean = lerp(lean, seat.desk ? .18 : .08,seat.sit)+seat.crouch*.45+seat.reach*.64;
    }
    const torsion =
      move * swing * 0.14 +
      (guard ? limit(yawLag, 0.45) * 0.58 + 0.19 * radio : this.look * 0.32) -
      wrist * 0.21 -
      0.12 * tablet -
      0.24 * stretch +
      bolt * 0.35 +
      0.05 * sin(t * 1.8) -
      rest * (guard ? 0.1 : 0.18);
    const spine = unit([sway * -0.009, sin(lean), cos(lean)]);

    const stepLift = !guard && !g.passages.transit && g.time < 0.32 && g.started ? beat(t, -0.21, 0.29, 0.21) : 0;
    this.stepLift = lerp(this.stepLift, stepLift, damping(22));
    hip[2] -= this.stepLift * 5 * (1 - move);
    const shoulder = add(hip, mul(spine, guard ? 49 : 47));
    const collarPoint = add(hip, mul(spine, 58 + breath * 0.9));
    const nod =
      -0.07 +
      0.085 * move +
      0.49 * tablet +
      0.5 * wrist +
      0.15 * check +
      0.13 * radio -
      0.2 * heard -
      0.28 * startled -
      0.18 * stretch -
      0.13 * strap +
      0.035 * breath +
      low * 0.21 -
      climb * 0.24;
    this.bones.fill(0);
    // Let the coat follow the pelvis as Ren goes prone or clears the rail.
    this.bind(0, hip, tilt(1.33 * crawl + 0.52 * vault), facing(-move * swing * 0.16));
    if (npc?.badge(g)) {
      const lift = card;
      this.bind(25, badgeOffset(lift, hip), tilt(0.13 + move * swing * 0.12), facing(0.55 * (1 - lift)));
    }
    this.bind(1, hip, spine, facing(torsion));
    // The torso can lag and gesture, but the visor points down the live sight cone.
    // Pitch in the turned head's frame so looking down doesn't change its bearing.
    if (guard) {
      const lateral = facing(yawLag);
      this.bind(2, collarPoint, [-lateral[1] * sin(nod), lateral[0] * sin(nod), cos(nod)], lateral);
    } else this.bind(2, collarPoint, tilt(nod + 0.28 * crawl), facing(this.look));
    // Rig both scarf tails to the jacket. The nape rotates up when crawling.
    const back = unit(cross(facing(torsion), spine));
    const knot = add(hip, add(mul(spine, 56), mul(back, 12)));
    const ear = add(collarPoint, [0, 0, 12]);
    const scanner: Vec = mix([-32, 10, 89], [-7, 57, 125 + breath], this.scanner);
    const handSpeed = damping(aim || crossing || bolt || using || radio || heard ? 33 : walking ? 27 : 18);
    for (let i = 0; i < 2; i++) {
      const side = i * 2 - 1;
      const leg = 3 + i * 3,
        arm = 9 + i * 3;
      const phase = (this.phase + i * 0.5) % 1;
      const flight = Math.max(0, (phase - 0.5) * 2);
      // Roll off the toe, flex early, and stretch forward for contact.
      const lift = sin(PI * flight) ** 2 * (1 + 0.42 * cos(PI * flight));
      const step = phase < 0.5 ? 1 - 4 * phase : 2 * ease(flight) - 1;
      const hipJoint = add(hip, [side * 11, -side * move * swing * 3, 0]);
      const planted: Vec = [
        side * lerp(guard ? 17 : 12, 10.5 + low, move),
        lerp(side * (guard ? 10 : 12), step * reach, move),
        11.5 + move * lift * (guard ? 7 : 12 - 7 * low),
      ];
      // Alternate planted feet on the 31 cm rungs. Each foot reaches past
      // its partner while the opposite hand supports the torso.
      const rungOffset = side * sin(PI * rung);
      const release = side * cos(PI * rung);
      // Two strokes across two cells. Move a planted palm backwards by
      // exactly the distance travelled, then lift it for the return stroke.
      const stroke = ((duct?.stroke ?? 2 * ease(f)) + i * 0.5) % 1;
      const recovery = Math.max(0, 2 * stroke - 1);
      const pull = stroke < 0.5 ? 1 - 4 * stroke : 2 * ease(recovery) - 1;
      const ankle = mix(
        mix(planted, [side * 21, side * 38 * (1 - 2 * f) - 6, 36 + side * 13 * sin(tau * f)], vault),
        [side * 18, -61 - 11 * pull, 12],
        crawl,
      );
      if (climb) {
        ankle[0] = lerp(ankle[0], side * 14, climb);
        ankle[1] = lerp(ankle[1], 22 - 10 * Math.max(0, release), climb);
        ankle[2] = lerp(ankle[2], 23 - 13 * rungOffset, climb);
      }
      if (seat) {
        ankle[1] = lerp(ankle[1], 35+side*3, seat.sit);
        ankle[2] = lerp(ankle[2], Math.max(12, hip[2]-49), seat.sit);
      }
      const knee = joint(hipJoint, ankle, [side * (0.075 + 1.6 * crawl), 1, -0.65 * crawl], 40);
      this.segment(leg, hipJoint, knee, 40);
      this.segment(leg + 1, knee, ankle, 40);
      this.bind(
        leg + 2,
        ankle,
        tilt((guard ? 0.32 : 0.53 - low * 0.32) * lift * move + 0.83 * crawl + 0.48 * vault),
        facing(side * (0.105 - move * 0.06)),
      );
      const root = add(shoulder, mul(facing(torsion), side * (guard ? 30 : 22)));
      const drive = side * move * cos(cycle - 0.28);
      let hand: Vec = [
        sway + side * (guard ? 39 : 30),
        (guard ? 10 : 8) - side * 6 * rest + drive * (guard ? 23 : 35 - low * 19) + 20 * low,
        hip[2] -
          6 +
          (guard ? 3 : 1) * (1 - side) * rest +
          (guard ? 3 : 12 - low * 6) * move +
          drive * 8 +
          Math.abs(drive) * 6 +
          1.4 * breath +
          23 * low,
      ];
      const reachTo = (w: number, target: Vec) => {
        if (w > 0) hand = mix(hand, target, w);
      };
      if (guard) {
        if (!i) reachTo(card, [-46, 37, 130]);
        reachTo(check, [side * 17, 54, 94 + side * 6 * sin(t * 3)]);
        reachTo(stoop, [side * 15, 43, 36]);
        if (i) reachTo(sweep, [12 + 15 * sin(elapsed * 1.6), 69, 63]);
        reachTo(place, [side * 15, 58, 99]);
        reachTo(tablet, add(scanner, i ? [16, 6 * sin(t * 4), 11 + 3 * cos(t * 5)] : [-7, -4, -7]));
        if (i) {
          reachTo(visor, add(ear, [22, 18 + 6 * sin(elapsed * 3), 14]));
          reachTo(panel, [9, 62, 132 + 15 * cos(t * 3.5)]);
          reachTo(strap, [12, 29, 130 + 4 * sin(elapsed * 5)]);
        } else reachTo(visor, [6, 27, 105]);
        reachTo(stretch, [side * 33, -13, 102]);
        reachTo(startled, [side * 36, 30, 123]);
        reachTo(scan ? 0.45 : 0, [side * 22, 29, 116]);
        reachTo(guarding, i ? [13, 35, 122] : [-24, 37, 111]);
        if (i && g.watch?.talking && g.watch.speech(g.time)?.second === attendant)
          reachTo(.82, [35, 44 + 10 * sin(t * 7), 120 + 12 * cos(t * 6)]);
        // Brace on hearing a sound. Only a radio call brings the hand to the ear.
        reachTo(heard, i ? [27, 38, 124] : [-15, 42, 105]);
        reachTo(wary * 0.65, [side * 20, 24, 121]);
        if (i) reachTo(radio, add(ear, [24, 14, 2]));
        else reachTo(radio, [-24, 33, 99]);
        if (pursuit) {
          if (i && g.time < g.radio.reportUntil && g.radio.radioSender === attendant)
            reachTo(1, add(ear, [24, 14, 2]));
          else if (pursuit.reaction && i) reachTo(1, [24, 58, 145]);
          else if (pursuit.grip) reachTo(1, [side * 19, 68, g.player.quiet ? 96 : 122]);
          else reachTo(move, [side * 28, 29 + drive * 31, 102 + drive * 19]);
        }
        if (aim && !g.hatch.searchingBelow) hand = [i ? 3 : -4, 63 - 13 * fired, 133 + fired * 13];
      } else {
        reachTo(startled, [side * 31, 27, 115]);
        reachTo(wrist, [i ? 2 : -4, i ? 39 : 37, 122 + (i ? 6 + sin(t * 6) * 2 : 0)]);
        if (i) reachTo(collar, add(collarPoint, [8, 21, 0]));
        reachTo(wary * 0.55, [side * 24, 25, 114]);
        if (e && using) {
          if (e.kind === 'steal' || e.kind === 'scan') {
            if (!i) reachTo(using, [-16, 61, e.kind === 'steal' ? 100 : 126]);
          } else if (e.item === 'case')
            reachTo(using, [side * 15, 56 - age * 23, pickup ? 31 : 105 + 36 * age]);
          else if (e.item === 'service' && g.ventilation.inside)
            reachTo(using, repair
              ? [side * (18 - using * 12), 62 + 4 * sin(age * 21), 80 + side * 7]
              : [side * (19 - using * 10), 62, 91 + side * 6]);
          else if (e.item === 'barrel') reachTo(using, [side * 18, 53 + age * 18, 86]);
          else if (e.item === 'cart') reachTo(using, [side * 21, 53 + age * 32, 110]);
          else if (e.item === 'computer' && (!carried || i))
            reachTo(using, [side * 29, 59, 109 + 3 * cos(age * 32 + i * PI)]);
          else if (i === Number(carried))
            reachTo(using, [side * 9, 64, e.item === 'light' ? 148 - age * 76 : 116 + 7 * cos(age * 9)]);
        }
        if (i) reachTo(bolt, [-8, 10 + 57 * sin((PI * (t - (g.equipment.bolt?.launched ?? 0))) / 0.4), 155]);
        reachTo(climb, [side * 21, 30 - 8 * Math.max(0, -release), 151 + 16 * rungOffset]);
        reachTo(toss, [side * 16, 58, 140]);
        reachTo(vault, [side * 24, 45 - 96 * f, 47]);
        reachTo(brace, [side * 26, 55, 22]);
        if (crawl) reachTo(crawl, [side * 24, 61 + (0.25 / 0.0119) * pull, 15 + sin(PI * recovery) * 15]);
        if (seat) {
          reachTo(seat.sit,seat.desk ? [side*16,56,89+sin(9*t+i*3)] : [side*19,28,hip[2]+10]);
          reachTo(seat.reach,[side*18,67-36*seat.slide,57]);
          if (!i) reachTo(seat.crouch,[-21-22*seat.door,44-28*seat.door,57]);
        }
      }
      if (!i && carried) hand = mix([guard ? -44 : -39, 5 + drive * 8, hip[2] + 1], [-12, 88, 45], crawl);
      const wristPos = (this.wrists[i] = init ? hand : mix(this.wrists[i], hand, handSpeed));
      // Keep wrists within the arm's reach even on the first frame of a turn.
      const offset = sub(wristPos, root);
      const length = Math.hypot(...offset);
      if (length > 59) {
        const clamped = add(root, mul(offset, 59 / length));
        for (let j = 0; j < 3; j++) wristPos[j] = clamped[j];
      }
      const elbow = joint(root, wristPos, [side * (guard ? 0.65 : 0.42), -0.95 + i * radio * 1.35, -1], 28);
      this.segment(arm, root, elbow, 28);
      this.segment(arm + 1, elbow, wristPos, 28);
      this.bind(arm + 2, wristPos, unit(add(sub(elbow, wristPos), [0, 0, 16])));
      if (!i && carried) this.bind(19, add(wristPos, [0, 0, -6]));
      if (i && aim) this.bind(17, wristPos);
      if (!guard) {
        // Keep the hanging cloth outside the back even at maximum forward lean.
        const flutter = 0.12 * sin(t * 3.6 + i);
        const trail = Math.max(lean + 0.36, 0.42 + move * 0.88 + flutter + vault + crawl * 1.32);
        const neck = add(knot, mul(cross(spine, back), i ? 5 : 8));
        this.bind(15 + i, neck, unit([(i ? 0.16 : -0.34) + limit(yawLag, 0.5), sin(trail), cos(trail)]));
      }
    }
    if (!guard) {
      // Additional shells inherit the exact transform of their mounting bone.
      const fit = (slot: number, bone: number) =>
        this.bones.copyWithin(slot * 16, bone * 16, (bone + 1) * 16);
      if (g.loadout.includes('magnet')) fit(20, 10);
      if (g.loadout.includes('blink')) {
        fit(21, 4);
        fit(22, 7);
      }
      if (g.loadout.includes('optic')) fit(23, 2);
      if (g.equipment.chanceReady) fit(24, 1);
      if (g.equipment.armor) fit(25, 1);
    }
    if (this.scanner > 0.09) this.bind(18, scanner, tilt(-1.5 + this.scanner * 1.15), facing(-0.22));
  }
}
