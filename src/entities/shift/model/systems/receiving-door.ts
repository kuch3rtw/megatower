import type { GuardView } from '../guard';
import type { PlayerCommands, PlayerView, VentilationView, VisionView } from '../ports';
import type { ReceivingWatch } from '../receiving-watch';
import { pt, dist, fixed, receivingDoor, stride, doorWalkSpeed } from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly watch?: Pick<ReceivingWatch, 'blocksDoor' | 'inside' | 'open' | 'sees'>;
  readonly patrolGuard: Pick<GuardView, 'inside' | 'pos' | 'pursuit'>;
  readonly time: number;
  readonly ventilation: Pick<VentilationView, 'inside'>;
  readonly player: Pick<PlayerView, 'pos' | 'walkSpeed'> & Pick<PlayerCommands, 'face' | 'relocate'>;
  readonly vision: Pick<VisionView, 'line' | 'sees' | 'visibleTo'>;
  readonly linked: boolean;
};

export class ReceivingDoor extends SessionSystem<Dependencies> {
  hasTen = false;
  get canEnterReceiving() {
    const g = this.context;
    return !g.watch || this.hasTen;
  }
  inside = false;
  returnedFromReceiving = false;
  crossingRequested = false;
  private crossedAt = -Infinity;
  duration = 0;
  get landing() {
    return this.inside ? receivingDoor.room : receivingDoor.hall;
  }
  cross() {
    const g = this.context;
    this.duration = stride / Math.min(doorWalkSpeed, g.player.walkSpeed);
    g.watch?.open(g.time, this.duration);
    this.inside = !this.inside;
    g.player.relocate(this.landing);
    if (!this.inside) this.returnedFromReceiving = true;
    g.player.face(this.inside ? Math.PI : 0);
    this.crossedAt = g.time;
  }
  get progress() {
    const g = this.context;
    const elapsed = g.time - this.crossedAt;
    return elapsed + 1e-8 >= this.duration ? 1 : elapsed / this.duration;
  }
  get blend() {
    return (1 - Math.cos(Math.PI * this.progress)) / 2;
  }
  // Position along the step through the door, in the destination room's axes.
  get doorwayPosition() {
    const g = this.context;
    const remaining = 1 - this.progress;
    return remaining ? pt(g.player.pos.x, g.player.pos.y + stride * (this.inside ? remaining : -remaining)) : g.player.pos;
  }
  // Only the warehouse side of the door is known to an alerted guard.
  get hallTarget() {
    const g = this.context;
    return g.ventilation.inside ? fixed.service : this.inside ? receivingDoor.hall : g.player.pos;
  }
  get thresholdWatched() {
    const g = this.context;
    return (!g.patrolGuard.inside && (dist(g.patrolGuard.pos, receivingDoor.hall) < 1.25 || g.vision.sees(receivingDoor.hall))) ||
      !!(g.watch && !g.watch.inside && g.watch.sees(g, receivingDoor.hall));
  }
  // Use exactly the same obstruction check for the reader and the crossing.
  get receivingBlocker() {
    const g = this.context;
    if (g.watch?.blocksDoor()) return 'duty';
    if (g.linked) {
      const landing = g.patrolGuard.inside ? receivingDoor.room : receivingDoor.hall;
      if (g.patrolGuard.pursuit?.crossing || dist(g.patrolGuard.pos, landing) < .75) return 'patrol';
    } else if (this.inside && this.thresholdWatched) return 'watched';
  }

  requestCrossing() { this.crossingRequested = true; }
  cancelCrossing() { this.crossingRequested = false; }
  collectPass() { this.hasTen = true; }
  enterRoom(inBay: boolean) { this.inside = inBay; }

  restoreForForecast(source: this) {
    this.hasTen = source.hasTen;
    this.inside = source.inside;
    this.returnedFromReceiving = source.returnedFromReceiving;
    this.crossedAt = source.crossedAt;
    this.duration = source.duration;
    this.crossingRequested = false;
  }
}
