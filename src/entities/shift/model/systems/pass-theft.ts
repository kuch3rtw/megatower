import type { GuardView, PassReach } from '../guard';
import type {
  EventsCommands, LiftView, PassagesView, PatrolView, PlayerCommands, PlayerView, ReaderView,
  VaultCommands, VaultView, WarehousePropsView, ZoneView,
} from '../ports';
import { SessionSystem } from './mission-system';
import { dirs } from '../rooms';
import { angle, dist, passable, pt, round, same, threshold, type Point } from '../world';

// The target belongs to one attempt. A forecast must never cancel a live order.
type Dependencies = PassReach & {
  readonly zone: Pick<ZoneView, 'warehouse'>;
  readonly vault: Pick<VaultView, 'doorLocked' | 'hasCard' | 'open'> & Pick<VaultCommands, 'collectCard'>;
  readonly reader: Pick<ReaderView, 'cardCheck'>;
  readonly events: Pick<EventsCommands, 'clearMessage' | 'note' | 'play' | 'record' | 'respond' | 'showEffect'>;
  readonly lift: Pick<LiftView, 'ascending'>;
  readonly locked: boolean;
  readonly passages: Pick<PassagesView, 'transit'>;
  readonly patrol: Pick<PatrolView, 'mode'>;
  readonly patrolGuard: Pick<GuardView, 'canReachPass' | 'pos' | 'pursuit' | 'wait'>;
  readonly player: Pick<PlayerView, 'hidden' | 'pos' | 'quiet' | 'route' | 'walkSpeed'> &
    Pick<PlayerCommands, 'face' | 'headTo' | 'stop'>;
  readonly props: Pick<WarehousePropsView, 'barrel' | 'cart'>;
  readonly started: boolean;
  readonly time: number;
};

export class PassTheft extends SessionSystem<Dependencies> {

  private target?: Point;
  get pending() { return !!this.target; }
  cancel() { this.target = undefined; }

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
  // Never pathfind to a moving actor. At most finish one unobstructed
  // approach step to the rear of a stationary guard.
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
