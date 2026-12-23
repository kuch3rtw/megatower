import { PatrolRoute, type Stop } from './patrol';
import type { Game, Point } from './game';

export type Pursuit = {
  last: Point;
  next?: Point;
  tunnelExit?: Point;
  through?: boolean;
  crossing?: number;
  entering?: boolean;
  home?: boolean;
  backup?: boolean;
  coverDoor?: boolean;
  reaction: number;
  grip: number;
  lost: number;
  checking: number;
};

// A guard owns its senses and chase state. Routes, tasks and equipment belong
// to the assignment. Both simulation and rendering read this same field of view.
export class Guard {
  pursuit?: Pursuit;
  inside = false;
  crossing = 0;
  suspicion = 0;
  visible = false;
  heardAt = -Infinity;
  sound?: Point;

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
      if (this.waypoint && this.walkTo(this.waypoint, dt)) {
        this.waypoint = undefined;
        if (this.pos.x === stop.p.x && this.pos.y === stop.p.y) this.waitAt(stop, firstWait);
      }
      return false;
    }
    return !this.countDown(dt);
  }

  copy() {
    return Object.assign(Object.create(Object.getPrototypeOf(this)), this, {
      pursuit: this.pursuit && { ...this.pursuit },
    }) as this;
  }

  rangeFor(g: Game) {
    const lit = g.power;
    if (this.pursuit && lit) return 6.6;
    if (g.watch?.talking) return 2.45;
    if (this.reporting(g)) return 1.15;
    if (!lit) return 3.2;
    if (this.aiming(g)) return 6.6;
    return this.occupied(g) ? 2.45 : 5.25;
  }

  get scanning() { return false; }
  badge(_g: Game): '09' | '10' | undefined { return undefined; }
  badgeLift(_g: Game) { return Number(this.scanning); }

  protected occupied(_g: Game) { return this.scanning; }
  protected searchingBelow(_g: Game) { return false; }
  protected reporting(_g: Game) { return false; }
  aiming(_g: Game) { return false; }
  drawsSector(g: Game) {
    return !this.crossing && !this.pursuit?.crossing && !this.searchingBelow(g);
  }

  spreadFor(g: Game) {
    return !g.power ? .39 : this.occupied(g) ? .48 : .78;
  }

  private facing(p: Point, halfAngle: number) {
    return Math.cos(Math.atan2(p.x - this.pos.x, p.y - this.pos.y) - this.heading) >= Math.cos(halfAngle);
  }

  line(g: Game, p: Point, sight = true, ignore?: Point) {
    return g.guardLine(this, p, sight, ignore);
  }

  sees(g: Game, p: Point, sight = true, ignore?: Point) {
    return Math.hypot(p.x - this.pos.x, p.y - this.pos.y) <= this.rangeFor(g) &&
      this.facing(p, this.spreadFor(g)) && this.line(g, p, sight, ignore);
  }

  hear(g: Game, p: Point, radius: number, inside: boolean) {
    if (this.inside !== inside || this.crossing || this.pursuit || this.aiming(g) || this.reporting(g)) return false;
    const d = Math.hypot(p.x - this.pos.x, p.y - this.pos.y);
    if (d > radius || (d > radius * .42 && g.soundBlocked(this, p))) return false;
    this.heardAt = g.time;
    this.sound = p;
    return true;
  }

  canReachPass(g: Game, p: Point, reach = 1.45) {
    const d = Math.hypot(p.x - this.pos.x, p.y - this.pos.y);
    return this.inside === g.inReceiving && g.doorProgress === 1 && !this.crossing && !this.pursuit &&
      !this.scanning && d >= .57 && d <= reach &&
      Math.cos(Math.atan2(p.x - this.pos.x, p.y - this.pos.y) - this.heading) <= -.65 &&
      g.guardReach(this, p);
  }

  recognitionTime(g: Game) {
    const direct = this.inside === g.inReceiving && !g.inRelay &&
      Math.hypot(g.pos.x - this.pos.x, g.pos.y - this.pos.y) <= 1 && this.facing(g.pos, this.spreadFor(g)/2);
    return (g.quiet ? .61 : .36) * (direct ? .5 : 1);
  }

  observe(g: Game, dt: number) {
    const searching = this.searchingBelow(g);
    const exposed = this.inside === g.inReceiving && !this.crossing && !this.pursuit?.crossing &&
      g.doorProgress === 1 && !g.hidden && !g.cloakLeft;
    const sameFloor = exposed && !searching && !g.inRelay &&
      (!g.transit || g.transit.id === 'rail' || g.exposedAtTunnel);
    const distance = Math.hypot(g.pos.x - this.pos.x, g.pos.y - this.pos.y);
    const contact = sameFloor && distance < .57 && g.guardReach(this, g.pos);
    this.visible = searching ? exposed && g.inBeam : sameFloor && this.sees(g, g.pos);
    if (!this.pursuit && !this.aiming(g)) {
      const rate = this.visible ? 1 / this.recognitionTime(g) : -.82;
      this.suspicion = Math.min(1, Math.max(0, this.suspicion + dt * rate));
    }
    const identified = contact || this.suspicion >= 1 || (sameFloor && this.visible && distance < .75);
    return { contact, identified, distance, visible: this.visible };
  }
}

// The warehouse assignment includes the hatch, the reporting desk and the
// legacy ranged response. A guard on a normal route needs none of these.
export class PatrolGuard extends Guard {
  badge(g: Game) {
    return g.guardHasCard && !g.doorLocked ? '09' as const : undefined;
  }
  badgeLift(g: Game) { return g.cardCheck; }
  hear(g: Game, p: Point, radius: number, inside: boolean) {
    if (g.mode === 'repair' || g.mode === 'recover' || g.mode === 'returnCase') return false;
    if (!super.hear(g, p, radius, inside)) return false;
    g.assign('investigate', p);
    this.sound = undefined;
    return true;
  }
  protected occupied(g: Game) { return !this.pursuit && g.busy; }
  protected reporting(g: Game) { return g.mode === 'report'; }
  protected searchingBelow(g: Game) { return g.searchingBelow; }
  aiming(g: Game) { return g.mode === 'aim'; }
  drawsSector(g: Game) { return !g.checkingHatch && super.drawsSector(g); }

  recognitionTime(g: Game) {
    if (g.mode === 'sweep' && !g.changingFloor) return g.quiet ? 1.06 : .85;
    return super.recognitionTime(g);
  }
}
