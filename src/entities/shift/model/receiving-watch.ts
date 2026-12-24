import type { GuardHandle } from './guard';
import type {
  ChaseCommands, EventsCommands, GuardRoutesCommands, LiftView, PassagesView,
  PlayerCommands, PlayerView, ReceivingDoorCommands, ReceivingDoorView, SecurityView,
  VentilationView, VisionCommands,
} from './ports';
import { Guard, type Hearing, type Observation, type PassReach } from './guard';
import { bay as receivingLayout } from './rooms';
import {
  Point, pt, pace, dist, angle, round, same,
  receivingDoor, stride, thresholdStep, pi, entrance, circuit,
  path, type NavigationState,
} from './world';
export type WatchTheft = PassReach & {
  readonly door10: Pick<ReceivingDoorView, 'hasTen'> & Pick<ReceivingDoorCommands, 'collectPass'>;
  readonly events: Pick<EventsCommands, 'play' | 'respond' | 'showEffect'>;
  readonly lift: Pick<LiftView, 'ascending'>;
  readonly locked: boolean;
  readonly passages: Pick<PassagesView, 'transit'>;
  readonly player: Pick<PlayerView, 'hidden' | 'pos' | 'quiet'> & Pick<PlayerCommands, 'face' | 'stop'>;
  readonly started: boolean;
  readonly time: number;
  readonly ventilation: Pick<VentilationView, 'inside'>;
};
export type WatchContext = Observation & NavigationState & {
  readonly capture: boolean;
  readonly chase: Pick<ChaseCommands, 'follow'>;
  readonly guardRoutes: Pick<GuardRoutesCommands, 'returnStep'>;
  readonly locked: boolean;
  lose(reason: string): void;
  readonly patrolGuard: Pick<GuardHandle, 'visible' | 'pursuit' | 'pauseFor'>;
  readonly security: Pick<SecurityView, 'alarm'>;
  readonly time: number;
  readonly vision: Pick<VisionCommands, 'recordSighting'>;
};

const conversation = ['Карта от хранилища\n№09 у меня.', 'Запасная в приёмке,\nза дверью №10.'];
const lineDuration = 2 * pace;
export const talkDuration = conversation.length * lineDuration;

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
  hear(g: Hearing, p: Point, radius: number, inside: boolean) {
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
    if (this.talking && conversation[i]) return { second: i % 2 === 1, text: conversation[i], cue: i === 0 ? '09' as const : '10' as const };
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
  canSteal(g: WatchTheft) {
    return g.started && !g.locked && !g.lift.ascending && !g.player.hidden && !g.passages.transit && !g.ventilation.inside &&
      g.player.quiet && !this.passStolen && !g.door10.hasTen && this.canReachPass(g, g.player.pos);
  }
  steal(g: WatchTheft) {
    if (!this.canSteal(g)) return;
    g.player.stop();
    this.passStolen = true;
    g.door10.collectPass();
    g.player.face(angle(g.player.pos, this.pos));
    g.events.showEffect({ kind: 'steal', badge: '10', p: g.player.pos, q: this.pos, t: g.time });
    g.events.respond('ren', 'accepted', '+ №10', 'Пропуск №10 · Приёмка');
    g.events.play('coin');
  }
  private checkPlayer(g: WatchContext, dt: number) {
    const { contact, identified } = this.observe(g, dt);
    if (g.capture) {
      if (this.pursuit || identified) {
        g.chase.follow(this, dt, contact);
        if (this.pursuit) {
          this.returning = true;
          this.returnStep = undefined;
        }
      }
      return;
    }
    this.aimed = this.visible && this.suspicion === 1 ? this.aimed + dt : 0;
    if (this.aimed > .65 || contact) {
      g.vision.recordSighting();
      g.lose('Тебя заметил дежурный приёмки');
    }
  }
  tick(g: WatchContext, dt: number) {
    this.checkPlayer(g, dt);
    if (this.talking) {
      if (g.time < talkDuration && g.patrol.mode === 'patrol' && !g.security.alarm && !this.visible && !g.patrolGuard.visible) return;
      this.talking = false;
      if (g.patrol.mode === 'patrol') g.patrolGuard.pauseFor(dt);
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
          : g.guardRoutes.returnStep(this.pos, stop.p);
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
      if (g.patrolGuard.pursuit?.crossing) return;
      this.crossing = stride / this.route.speed;
      this.open(g.time, this.crossing);
    }
    this.nextStop();
    if (this.stop.name === 'crossAisle') {
      if (!this.longRound) this.step = this.route.index('returnAisle');
      this.longRound = !this.longRound;
    }
  }

  override restoreForForecast(source: this) {
    super.restoreForForecast(source);
    this.returning = source.returning;
    this.inspection = source.inspection;
    this.longRound = source.longRound;
    this.returnStep = source.returnStep;
    this.searchLeft = source.searchLeft;
    this.talking = source.talking;
    this.firstRound = source.firstRound;
    this.missing = source.missing;
    this.passStolen = source.passStolen;
    this.openUntil = source.openUntil;
    this.opened = source.opened;
    this.noticeUntil = source.noticeUntil;
    this.aimed = source.aimed;
  }
}
