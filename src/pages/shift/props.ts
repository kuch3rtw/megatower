import { dist, items, type Game, type Item } from './game';
import type { Hint } from './guide';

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
  private active?: Item;
  rotor = 0;
  angle = 0;
  private amount = 0;
  private returning?: Item;
  private returnTime = 0;
  private returnAmount = 0;
  private openingFrom = 0;
  private action?: Game['effect'];
  private beat = 0;

  update(g: Game, selected?: Item, hint?: Hint) {
    if (g !== this.game || g.time < this.previous) {
      this.game = g;
      this.previous = 0;
      this.speed = Number(g.power);
      this.rotor = 0;
      this.active = this.returning = this.action = undefined;
      this.angle = 0;
    }
    const dt = g.time - this.previous;
    this.previous = g.time;
    const power = Number(g.power);
    const k = g.power ? 3 : 1.55;
    const decay = Math.exp(-k * dt);
    this.rotor += dt * power + ((this.speed - power) * (1 - decay)) / k;
    this.speed = power + (this.speed - power) * decay;

    // Avoid a chorus of previews where several objects share one tile.
    let next: Item | undefined;
    if (g.started && !g.outcome && !g.hidden && !g.danger && !g.cloakLeft && !g.transit) {
      if (hint && hint !== 'step') next = hint;
      else if (selected) next = selected;
      else if (g.trail.length > 1) {
        let best = 2.28;
        for (const id of items) {
          if (id === 'barrel' || id === 'service') continue;
          if ((id === 'case' && !g.canPickUp) || (id === 'lift' && !g.cargo) || (id === 'radio' && g.radioAt))
            continue;
          const d = dist(g.pos, g.at(id));
          if (d < best) {
            best = d;
            next = id;
          }
        }
      }
      if (g.effect && g.effect.item === next && g.time - g.effect.t < 1.3) next = undefined;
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
    if (this.action !== g.effect) {
      this.openingFrom = this.angle;
      this.action = g.effect;
    }
    const using = g.effect?.item === 'locker' ? g.time - g.effect.t : 10;
    this.angle =
      using < 0.7
        ? (this.openingFrom + (1.41 - this.openingFrom) * ease(using / (g.hidden ? 0.17 : 0.1))) *
          (1 - ease((using - 0.39) / 0.31))
        : 0.32 * this.cue('locker');
  }

  cue(id: Item) {
    const returning =
      this.returning === id ? this.returnAmount * (1 - ease((this.previous - this.returnTime) / 0.23)) : 0;
    return Math.max(returning, this.active === id ? this.amount : 0);
  }

  get rattle() {
    return this.cue('light') * (0.16 + 0.14 * Math.sin(24 * this.beat)) * (1 - ease((this.beat - 0.5) / 0.5));
  }
}
