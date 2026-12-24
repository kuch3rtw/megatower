import { PatrolRoute, type Stop } from './patrol';
import type { Point } from './world';

export abstract class RouteActor {
  step = 0;
  private waypoint?: Point;
  constructor(public pos: Point, public heading: number, public wait = 0,
    readonly route = new PatrolRoute([{ p: pos, face: heading, wait }])) {}

  get stop() { return this.route.stops[this.step]; }

  nextStop() {
    this.waypoint = undefined;
    this.step = this.route.next(this.step);
  }

  waitAt(stop: Stop = this.stop, duration = stop.wait) {
    this.waypoint = undefined;
    this.heading = stop.face;
    this.wait = duration;
  }

  countDown(dt: number) {
    this.wait = Math.max(0, this.wait - dt);
    return this.wait > 0;
  }

  turn(target: number, dt: number) {
    const d = target - this.heading;
    this.heading += Math.max(-dt * 5, Math.min(dt * 5, Math.atan2(Math.sin(d), Math.cos(d))));
  }

  // Also used for returning from an investigation. Callers choose a reachable
  // waypoint, speed and whether the guard needs to turn gradually.
  walkTo(p: Point, dt: number, speed = this.route.speed, turn = false) {
    const dx = p.x - this.pos.x, dy = p.y - this.pos.y;
    const distance = Math.hypot(dx, dy);
    if (!distance) return true;
    const direction = Math.atan2(dx, dy);
    if (turn) this.turn(direction, dt);
    else this.heading = direction;
    const f = Math.min(1, dt * speed / distance);
    this.pos = f === 1 ? p : { x: this.pos.x + dx*f, y: this.pos.y + dy*f };
    return f === 1;
  }

  // Advance an ordinary segment. A completed wait hands control back to
  // the assignment for door checks, alternate paths or a simple nextStop().
  patrolSegment(dt: number, path: (from: Point, to: Point) => Point[] | undefined, firstWait?: number) {
    const stop = this.stop;
    if (this.pos.x !== stop.p.x || this.pos.y !== stop.p.y) {
      if (!this.waypoint) {
        const steps = path(this.pos, stop.p);
        if (!steps?.length) return false;
        // Walk to the first bend without pausing at every tile on a straight aisle.
        const axis = steps[0].x === this.pos.x ? 'x' : 'y';
        for (const tile of steps) {
          if (tile[axis] !== this.pos[axis]) break;
          this.waypoint = tile;
        }
      }
      if (this.waypoint && this.walkTo(this.waypoint, dt, stop.approachSpeed)) {
        this.waypoint = undefined;
        if (this.pos.x === stop.p.x && this.pos.y === stop.p.y) this.waitAt(stop, firstWait);
      }
      return false;
    }
    return !this.countDown(dt);
  }

  pauseFor(duration: number) { this.wait = duration; }
  face(heading: number) { this.heading = heading; }
  sweep(dt: number) { this.heading += dt * 1.65; }

  restoreForForecast(source: this) {
    this.step = source.step;
    this.waypoint = source.waypoint;
    this.pos = source.pos;
    this.heading = source.heading;
    this.wait = source.wait;
  }
}
