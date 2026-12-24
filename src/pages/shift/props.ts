import {
  seconds, type Game, type MissionEffect, type Item, nearby, ordered, previewAllowed, type InteractionId, type Hint,
} from '../../entities/shift';

const ease = (t: number) => {
  t = Math.min(1, Math.max(0, t));
  return t * t * (3 - 2 * t);
};

// Use the simulation clock, including for winding down after a power cut.
// Props never issue an order, change collision or produce noise for the AI.
export class PropMotion {
  private game?: Game;
  private previous = 0;
  private speed = 1;
  private started = 0;
  private active?: InteractionId;
  displayTime = 0;
  rotor = 0;
  angle = 0;
  private amount = 0;
  private returning?: InteractionId;
  private returnTime = 0;
  private returnAmount = 0;
  private openingFrom = 0;
  private action?: MissionEffect;
  private beat = 0;

  update(g: Game, selected?: Item, hint?: Hint, clock = 0) {
    this.displayTime = g.started ? seconds(g.time + g.lift.rideTime) : clock / 1000;
    if (g !== this.game || g.time < this.previous) {
      this.game = g;
      this.previous = 0;
      this.speed = Number(g.props.power);
      this.rotor = 0;
      this.active = this.returning = this.action = undefined;
      this.angle = 0;
    }
    const dt = g.time - this.previous;
    this.previous = g.time;
    const power = Number(g.props.power);
    const k = g.props.power ? 3 : 1.55;
    const decay = Math.exp(-k * dt);
    this.rotor += dt * power + ((this.speed - power) * (1 - decay)) / k;
    this.speed = power + (this.speed - power) * decay;

    // Avoid a chorus of previews where several objects share one tile.
    let next: InteractionId | undefined;
    if (previewAllowed(g)) {
      next = hint && hint !== 'step' ? hint : selected ?? ordered(g) ?? nearby(g)?.id;
      if (g.events.effect && g.events.effect.item === next && g.time - g.events.effect.t < 1.3) next = undefined;
    }
    if (next !== this.active) {
      if (this.active && this.amount > 0) {
        this.returning = this.active;
        this.returnTime = g.time;
        this.returnAmount = this.amount;
      }
      this.active = next;
      this.started = g.time;
    }
    this.beat = (g.time - this.started) % 4.8;
    this.amount = ease(this.beat / 0.35) * (1 - ease((this.beat - 1.08) / 0.54));
    if (this.action !== g.events.effect) {
      this.openingFrom = this.angle;
      this.action = g.events.effect;
    }
    const using = g.events.effect?.item === 'locker' ? g.time - g.events.effect.t : 10;
    this.angle =
      using < 0.7
        ? (this.openingFrom + (1.41 - this.openingFrom) * ease(using / (g.player.hidden ? 0.17 : 0.1))) *
          (1 - ease((using - 0.39) / 0.31))
        : 0.32 * this.cue('locker');
  }

  cue(id: InteractionId) {
    const returning =
      this.returning === id ? this.returnAmount * (1 - ease((this.previous - this.returnTime) / 0.23)) : 0;
    return Math.max(returning, this.active === id ? this.amount : 0);
  }

  get rattle() {
    return this.cue('light') * (0.16 + 0.14 * Math.sin(24 * this.beat)) * (1 - ease((this.beat - 0.5) / 0.5));
  }
}
