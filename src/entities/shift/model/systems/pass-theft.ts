import type { Interception } from '../patrol';
import type { ReceivingWatch, WatchTheft } from '../receiving-watch';
import type { GuardView } from '../guard';
import type {
  EventsCommands, LiftView, PassagesView, PatrolView, PlayerCommands, PlayerView, ReaderView,
  VaultCommands, VaultView, WarehousePropsView, ZoneView,
} from '../ports';
import { SessionSystem } from './mission-system';
import { dirs } from '../rooms';
import { angle, dist, passable, pt, round, same, threshold, type Point } from '../world';

// The target belongs to one attempt. A forecast must never cancel a live order.
type GuardId = 'patrol' | 'watch';
type Dependencies = WatchTheft & {
  readonly watch?: Pick<ReceivingWatch, 'pos' | 'heading' | 'canReachPass' | 'steal' | 'pursuit' | 'passStolen' | 'heardAt' | 'inside' | 'stop' | 'wait' | 'crossing'>;
  readonly zone: Pick<ZoneView, 'warehouse'>;
  readonly vault: Pick<VaultView, 'doorLocked' | 'hasCard' | 'open'> & Pick<VaultCommands, 'collectCard'>;
  readonly reader: Pick<ReaderView, 'cardCheck'>;
  readonly events: Pick<EventsCommands, 'clearMessage' | 'note' | 'play' | 'record' | 'respond' | 'showEffect'>;
  readonly lift: Pick<LiftView, 'ascending'>;
  readonly locked: boolean;
  readonly passages: Pick<PassagesView, 'transit'>;
  readonly patrol: Pick<PatrolView, 'mode'>;
  readonly patrolGuard: Pick<GuardView, 'canReachPass' | 'pos' | 'pursuit' | 'wait' | 'heading' | 'inside' | 'heardAt' | 'stop' | 'crossing'>;
  readonly player: Pick<PlayerView, 'hidden' | 'pos' | 'quiet' | 'route' | 'walkSpeed'> &
    Pick<PlayerCommands, 'face' | 'headTo' | 'stop' | 'go' | 'toggleQuiet'>;
  readonly props: Pick<WarehousePropsView, 'barrel' | 'cart'>;
  readonly started: boolean;
  readonly time: number;
};

export class PassTheft extends SessionSystem<Dependencies> {

  private target?: Point;
  private approach?: { id: GuardId; cell: Point; origin: Point; heading: number };
  private meeting?: Interception;
  private waiting = false;
  get awaitingDeparture() { return this.waiting; }
  get intercepting() { return this.meeting; }
  get pending() { return !!this.target || !!this.approach || !!this.meeting; }
  get approaching() { return this.approach?.id ?? this.meeting?.id; }
  cancel() {
    this.target = this.approach = this.meeting = undefined;
    this.waiting = false;
  }

  private interruption(plan: Interception) {
    const g = this.context;
    const npc = plan.id === 'watch' ? g.watch : g.patrolGuard;
    if (!npc || npc.inside !== plan.inside || npc.crossing || g.door10.inside !== plan.inside ||
        g.ventilation.inside || g.player.hidden || g.passages.transit) return 'Цель ушла';
    if (npc.pursuit || g.patrolGuard.pursuit || g.watch?.pursuit || g.patrol.mode === 'aim') return 'Началась погоня';
    if (plan.id === 'watch' ? g.door10.hasTen || g.watch?.passStolen : g.vault.hasCard || g.vault.doorLocked)
      return 'Карта недоступна';
    if (npc.heardAt !== plan.heardAt || (plan.id === 'patrol' && g.patrol.mode !== 'patrol')) return 'Охранник отвлёкся';
    if (g.time >= plan.end) return 'Время вышло';
    const sample = plan.path.find(s => s.time >= g.time) ?? plan.path.at(-1)!;
    if (dist(sample.p, npc.pos) > .72) return 'Маршрут изменился';
  }

  intercept(plan: Interception, paused = false) {
    const g = this.context;
    const reason = this.interruption(plan);
    if (reason) return g.events.note(reason + ' · Перехват отменён');
    const delay = g.time < plan.depart && !g.player.route.length;
    if (delay) g.player.stop();
    else if (!g.player.go(plan.cell, paused)) return;
    if (!g.player.quiet) g.player.toggleQuiet();
    this.meeting = plan;
    this.waiting = delay;
  }

  private checkMeeting(plan: Interception) {
    const g = this.context;
    const reason = this.interruption(plan) || (!g.player.quiet ? 'Выключен тихий шаг' :
      !this.waiting && !same(g.player.route.at(-1) ?? g.player.pos, plan.cell) ? 'Путь изменился' : '');
    if (reason) {
      g.player.stop();
      g.events.respond('ren', 'blocked', 'Перехват отменён', reason + ' · Перехват отменён');
      return;
    }
    if (this.waiting) {
      if (g.time < plan.depart) return;
      this.cancel();
      if (!g.player.go(plan.cell)) return;
      this.meeting = plan;
    }
    const guard = plan.id === 'watch' ? g.watch! : g.patrolGuard;
    if (g.player.route.length || !guard.wait || guard.stop !== plan.stop || !same(guard.pos, plan.stop.p) ||
        Math.cos(guard.heading - plan.stop.face) < .99 || !this.canTakeAt(plan.id, g.player.pos) ||
        (plan.id === 'patrol' && g.reader.cardCheck)) return;
    this.cancel();
    if (plan.id === 'watch') g.watch!.steal(g);
    else this.steal();
  }

  canTakeAt(id: GuardId, cell: Point) {
    const g = this.context;
    if (id === 'patrol') return this.behind(cell, 1.45);
    return !!g.watch && g.started && !g.locked && !g.lift.ascending && !g.player.hidden &&
      !g.passages.transit && !g.ventilation.inside && !g.watch.passStolen && !g.door10.hasTen &&
      g.watch.canReachPass(g, cell);
  }

  // A direct approach is tied to the current position.
  approachPass(id: GuardId, cell: Point, paused = false) {
    const g = this.context;
    const guard = id === 'watch' ? g.watch : g.patrolGuard;
    if (!guard || !this.canTakeAt(id, cell)) {
      g.events.note('Положение изменилось. Кража отменена');
      return;
    }
    const here = same(cell, g.player.pos);
    if (!here && !g.player.go(cell, paused)) return;
    if (here) g.player.stop();
    if (!g.player.quiet) g.player.toggleQuiet();
    if (here && !paused) {
      if (id === 'watch') g.watch?.steal(g);
      else this.request();
      return;
    }
    this.approach = { id, cell, origin: guard.pos, heading: guard.heading };
    if (!paused) this.check();
  }

  private checkApproach(order: NonNullable<PassTheft['approach']>) {
    const g = this.context;
    const { id, cell, origin, heading } = order;
    const guard = id === 'watch' ? g.watch : g.patrolGuard;
    if (!guard || !g.player.quiet || dist(guard.pos, origin) > .55 ||
        Math.cos(guard.heading - heading) < .65 || !this.canTakeAt(id, cell) ||
        !same(g.player.route.at(-1) ?? g.player.pos, cell)) {
      g.player.stop();
      const reason = !g.player.quiet ? 'Выключен тихий шаг' : guard?.pursuit ? 'Началась погоня' :
        guard && Math.cos(guard.heading - heading) < .65 ? 'Охранник обернулся' : 'Позиция изменилась';
      g.events.respond('ren', 'blocked', 'Кража отменена', reason + ' · Кража отменена');
      return;
    }
    if (g.player.route.length || (id === 'patrol' && g.reader.cardCheck)) return;
    this.cancel();
    if (id === 'watch') g.watch?.steal(g);
    else this.steal();
  }

  private behind(p: Point, reach: number) {
    const g = this.context;
    if (
      !g.started ||
      g.lift.ascending ||
      g.locked ||
      !g.zone.warehouse ||
      g.passages.transit ||
      g.player.hidden ||
      g.vault.hasCard ||
      !!g.patrolGuard.pursuit ||
      g.vault.doorLocked ||
      g.patrol.mode === 'aim'
    )
      return false;
    return g.patrolGuard.canReachPass(g, p, reach);
  }
  get behindGuard() {
    return this.behind(this.context.player.pos, 1.45);
  }
  get canSteal() {
    return this.context.player.quiet && this.behindGuard && !this.context.reader.cardCheck;
  }
  // The quick hand shortcut only offers one step behind a stationary guard.
  get theftStep() {
    const g = this.context;
    if (!g.player.quiet || !g.patrolGuard.wait || !this.behind(g.player.pos, 2.3) || this.behindGuard) return;
    const next = g.player.route[0];
    if (next && this.behind(next, 1.45) && g.patrolGuard.wait > dist(g.player.pos, next) / g.player.walkSpeed) return next;
    if (g.patrolGuard.wait <= 1 / g.player.walkSpeed) return;
    if (!same(round(g.player.pos), g.player.pos)) return;
    for (const d of dirs) {
      const q = pt(g.player.pos.x + d.x, g.player.pos.y + d.y);
      if (this.behind(q, 1.45) && passable(g, g.player.pos, q)) return q;
    }
  }
  get canPrepareTheft() {
    return this.context.player.quiet && (this.behindGuard || !!this.theftStep);
  }
  private stopForTheft() {
    const g = this.context;
    g.player.stop();
    // Completing a half-step into the guard would turn a successful tap
    // into an immediate capture. Return along that same edge instead.
    const next = g.player.route[0];
    if (next && dist(next, g.patrolGuard.pos) < 0.8) {
      g.player.headTo(pt(next.x + Math.sign(g.player.pos.x - next.x), next.y + Math.sign(g.player.pos.y - next.y)));
    }
  }
  request() {
    const g = this.context;
    if (this.pending) {
      g.player.stop();
      g.events.note('Кража отменена');
      return;
    }
    if (this.canSteal) {
      this.steal();
      return;
    }
    const step = this.theftStep;
    if (!step && !(g.player.quiet && this.behindGuard && g.reader.cardCheck)) {
      // The guard can turn between touch-down and release.
      if (g.zone.warehouse && !g.passages.transit && g.player.route[0] && dist(g.player.route[0], g.patrolGuard.pos) < 0.8)
        this.stopForTheft();
      g.events.note(g.player.quiet ? 'Подойди ближе со спины' : 'Подкрадись со спины в режиме «Тихо»', 'advice');
      return;
    }
    this.stopForTheft();
    if (step) g.player.headTo(step);
    this.target = g.patrolGuard.pos;
    g.events.clearMessage();
  }
  check() {
    const g = this.context;
    if (this.meeting) return this.checkMeeting(this.meeting);
    if (this.approach) return this.checkApproach(this.approach);
    if (!this.target) return;
    if (!same(g.patrolGuard.pos, this.target) || !g.player.quiet || !this.behind(g.player.pos, 2.3)) {
      g.player.stop();
      g.events.note('Положение изменилось. Кража отменена');
    } else if (!g.player.route.length && !g.reader.cardCheck) {
      this.target = undefined;
      this.steal();
    }
  }
  steal() {
    const g = this.context;
    if (!this.canSteal) return false;
    this.stopForTheft();
    g.vault.collectCard();
    g.events.showEffect({ kind: 'steal', p: g.player.pos, q: g.patrolGuard.pos, t: g.time });
    if (!g.player.route.length) g.player.face(angle(g.player.pos, g.patrolGuard.pos));
    g.events.record('Кража карты');
    g.events.play('coin');
    g.events.respond('ren', 'accepted', '+ №09',
      same(g.patrolGuard.pos, threshold)
        ? 'Карта у тебя. Дождись, пока он отойдёт'
        : 'Карта у тебя. Приложи её к двери 09',
    );
    return true;
  }
}
