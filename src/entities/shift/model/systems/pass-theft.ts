import type { ReceivingWatch, WatchTheft } from '../receiving-watch';
import type { GuardView } from '../guard';
import type {
  EventsCommands, LiftView, PassagesView, PatrolView, PlayerCommands, PlayerView, ReaderView,
  VaultCommands, VaultView, WarehousePropsView, ZoneView,
} from '../ports';
import { SessionSystem } from './mission-system';
import { bay, dirs } from '../rooms';
import { angle, clear, dist, passable, pt, round, same, threshold, type Point } from '../world';

// The target belongs to one attempt. A forecast must never cancel a live order.
type GuardId = 'patrol' | 'watch';
type Dependencies = WatchTheft & {
  readonly watch?: Pick<ReceivingWatch, 'pos' | 'inside' | 'crossing' | 'canReachPass' | 'steal' | 'pursuit' | 'passStolen'>;
  readonly zone: Pick<ZoneView, 'warehouse'>;
  readonly vault: Pick<VaultView, 'doorLocked' | 'hasCard' | 'open'> & Pick<VaultCommands, 'collectCard'>;
  readonly reader: Pick<ReaderView, 'cardCheck'>;
  readonly events: Pick<EventsCommands, 'clearMessage' | 'note' | 'play' | 'record' | 'respond' | 'showEffect'>;
  readonly lift: Pick<LiftView, 'ascending'>;
  readonly locked: boolean;
  readonly passages: Pick<PassagesView, 'transit'>;
  readonly patrol: Pick<PatrolView, 'mode'>;
  readonly patrolGuard: Pick<GuardView, 'canReachPass' | 'pos' | 'pursuit' | 'wait' | 'inside' | 'crossing'>;
  readonly player: Pick<PlayerView, 'hidden' | 'pos' | 'quiet' | 'route' | 'walkSpeed'> &
    Pick<PlayerCommands, 'face' | 'headTo' | 'stop' | 'go' | 'planWalk' | 'toggleQuiet'>;
  readonly props: Pick<WarehousePropsView, 'barrel' | 'cart'>;
  readonly started: boolean;
};

export class PassTheft extends SessionSystem<Dependencies> {

  private order?: { id: GuardId; cell: Point };
  get pending() { return !!this.order; }
  get approaching() { return this.order?.id; }
  cancel() { this.order = undefined; }

  nearbyFloor(id: GuardId) {
    const g = this.context;
    const guard = id === 'watch' ? g.watch : g.patrolGuard;
    const cells: Point[] = [];
    if (!guard) return cells;
    for (let x = Math.ceil(guard.pos.x - 1.45); x <= guard.pos.x + 1.45; x++) {
      for (let y = Math.ceil(guard.pos.y - 1.45); y <= guard.pos.y + 1.45; y++) {
        const q = pt(x, y), d = dist(q, guard.pos);
        if (d >= .57 && d <= 1.45 && (guard.inside ? bay.open(q) : clear(g, q))) cells.push(q);
      }
    }
    return cells;
  }

  // Menu previews and active orders use the same positions and shortest paths.
  planApproach(id: GuardId, paused = false) {
    const g = this.context;
    const guard = id === 'watch' ? g.watch : g.patrolGuard;
    const rear: Point[] = [];
    const near = this.canTakeAt(id, g.player.pos);
    let steal = near ? g.player.pos : undefined;
    let steps: readonly Point[] | undefined;
    let destination: Point | undefined;
    let shortest = Infinity;
    if (guard) for (const q of this.nearbyFloor(id)) {
      const path = g.player.planWalk(q, paused, guard.pos);
      if (!path || path.some(p => dist(p, guard.pos) < .57)) continue;
      if (path.length && path.length < shortest) {
        shortest = path.length;
        destination = q;
      }
      if (!this.canTakeAt(id, q)) continue;
      rear.push(q);
      if (!near && (!steps || path.length < steps.length)) {
        steal = q;
        steps = path;
      }
    }
    return { near, steal, steps, destination, rear };
  }

  canTakeAt(id: GuardId, cell: Point) {
    const g = this.context;
    if (id === 'patrol') return this.behind(cell, 1.45);
    return !!g.watch && g.started && !g.locked && !g.lift.ascending && !g.player.hidden &&
      !g.passages.transit && !g.ventilation.inside && !g.watch.passStolen && !g.door10.hasTen &&
      g.watch.canReachPass(g, cell);
  }

  approachPass(id: GuardId, cell: Point, paused = false) {
    const g = this.context;
    const guard = id === 'watch' ? g.watch : g.patrolGuard;
    // The guard can move between pressing and releasing the action.
    const target = this.canTakeAt(id, cell) ? cell : this.planApproach(id, paused).steal;
    if (!guard || !target) {
      g.events.note('Нет подхода со спины');
      return;
    }
    if (same(target, g.player.pos)) g.player.stop();
    else if (!g.player.go(target, paused, guard.pos)) return;
    if (!g.player.quiet) g.player.toggleQuiet();
    this.order = { id, cell: target };
    if (!paused) this.check();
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
    this.order = { id: 'patrol', cell: step ?? g.player.pos };
    g.events.clearMessage();
  }
  check() {
    if (!this.order) return;
    const g = this.context;
    const { id, cell } = this.order;
    const guard = id === 'watch' ? g.watch : g.patrolGuard;
    const unavailable = id === 'watch' ? g.door10.hasTen || g.watch?.passStolen : g.vault.hasCard || g.vault.doorLocked;
    if (!guard || guard.crossing || guard.inside !== g.door10.inside || guard.pursuit || unavailable || !g.player.quiet) {
      g.player.stop();
      const reason = !g.player.quiet ? 'Выключен тихий шаг' : guard?.pursuit ? 'Началась погоня' :
        unavailable ? 'Карта недоступна' : 'Охранник вышел из комнаты';
      g.events.respond('ren', 'blocked', 'Кража отменена', reason + ' · Кража отменена');
      return;
    }

    if (this.canTakeAt(id, g.player.pos) && (!g.player.route.length || !this.canTakeAt(id, cell))) {
      if (id === 'patrol' && g.reader.cardCheck) {
        if (g.player.route.length) {
          this.stopForTheft();
          this.order = { id, cell: g.player.route[0] ?? g.player.pos };
        }
        return;
      }
      if (id === 'watch') g.watch!.steal(g);
      else this.steal();
      return;
    }

    // Follow this guard, never a forecast. A temporary lack of rear cells
    // (for example during a turn) does not discard the player's command.
    if (g.player.route.length && this.canTakeAt(id, cell) &&
        !g.player.route.some(p => dist(p, guard.pos) < .57)) return;
    const next = this.planApproach(id).steal;
    if (!next || same(next, g.player.pos)) return;
    // go clears previous orders, so restore only this attempt after a successful reroute.
    if (g.player.go(next, false, guard.pos)) this.order = { id, cell: next };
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
