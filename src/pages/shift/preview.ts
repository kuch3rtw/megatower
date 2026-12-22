import { pace, type Game, type Point } from './game';

// The optic plots a dotted line sampled every 0.4 seconds. Reuse that line
// for up to 0.1 seconds, but react to a new order or distraction immediately.
export class PatrolPreview {
  private game?: Game;
  private at = -Infinity;
  private key = '';
  private points: Point[] = [];

  read(g: Game) {
    const key = [
      g.mode,
      g.index,
      g.target.x,
      g.target.y,
      g.wait > 0,
      g.open,
      g.hatchOpen,
      g.power,
      g.cart.x,
      g.barrel.x,
      g.security,
      !!g.diagnosticLeft,
      g.missingReported,
      g.parcel.kind,
      g.radioAt,
      g.bolt?.launched,
      g.pulse?.t,
      g.effect?.t,
    ].join('/');
    if (this.game !== g || this.key !== key || g.time < this.at || g.time - this.at >= 0.1 * pace) {
      this.game = g;
      this.key = key;
      this.at = g.time;
      this.points = g.forecast();
    }
    return this.points;
  }
}
