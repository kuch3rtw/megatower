import { forecastPatrol, pace, type Game, type Point } from '../../entities/shift';

// The optic plots a dotted line sampled every 0.4 seconds. Reuse that line
// for up to 0.1 seconds, but react to a new order or distraction immediately.
export class PatrolPreview {
  private game?: Game;
  private at = -Infinity;
  private key = '';
  private points: Point[] = [];

  read(g: Game) {
    const key = [
      g.patrol.mode,
      g.patrolGuard.step,
      g.patrol.target.x,
      g.patrol.target.y,
      g.patrolGuard.wait > 0,
      g.vault.open,
      g.hatch.hatchOpen,
      g.props.power,
      g.props.cart.x,
      g.props.barrel.x,
      g.security.state,
      !!g.security.diagnosticLeft,
      g.security.missingReported,
      g.cargo.parcel.kind,
      g.props.radioAt,
      g.equipment.bolt?.launched,
      g.events.pulse?.t,
      g.events.effect?.t,
    ].join('/');
    if (this.game !== g || this.key !== key || g.time < this.at || g.time - this.at >= 0.1 * pace) {
      this.game = g;
      this.key = key;
      this.at = g.time;
      this.points = forecastPatrol(g);
    }
    return this.points;
  }
}
