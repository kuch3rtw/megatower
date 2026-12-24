import { RouteActor } from './route-actor';
import { pi, thresholdStep, type Point } from './world';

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

// A chase lives on its actor. Movement, perception and capture share the same live view.
export abstract class PursuitActor extends RouteActor {
  pursuit?: Pursuit;
  inside = false;

  private get active() {
    if (!this.pursuit) throw new Error('No active pursuit');
    return this.pursuit;
  }

  startPursuit(last: Point, reaction: number, coverDoor?: boolean): Readonly<Pursuit> {
    this.wait = 0;
    const backup = coverDoor !== undefined;
    return this.pursuit = {
      last, reaction, grip: 0, lost: backup ? .01 : 0, checking: 0,
      ...(backup ? { backup, coverDoor } : {}),
    };
  }

  endPursuit() { this.pursuit = undefined; }

  trackSighting(last: Point, tunnelExit?: Point) {
    const chase = this.active;
    chase.home = chase.through = chase.backup = chase.coverDoor = false;
    chase.last = last;
    chase.tunnelExit = tunnelExit;
    chase.lost = chase.checking = 0;
  }

  countLostTime(dt: number) { this.active.lost += dt; }
  searchFor(dt: number) { this.active.checking += dt; }
  reactToSighting(dt: number) {
    const chase = this.active;
    chase.reaction = Math.max(0, chase.reaction - dt);
  }
  holdContact(close: boolean, dt: number) {
    const chase = this.active;
    chase.grip = close ? chase.grip + dt : 0;
    return chase.grip;
  }

  planPursuitStep(next?: Point) { this.active.next = next; }
  advancePursuit(pos: Point, arrived: boolean) {
    this.pos = pos;
    if (arrived) this.active.next = undefined;
  }

  returnThroughDoor() {
    const chase = this.active;
    chase.home = chase.through = true;
    chase.checking = 0;
  }

  beginCrossing(duration: number) {
    const chase = this.active;
    chase.entering = !this.inside;
    chase.crossing = duration;
  }

  advanceCrossing(dt: number, duration: number, resumeRoute: boolean) {
    const chase = this.active;
    const entering = !!chase.entering;
    chase.crossing = Math.max(0, (chase.crossing ?? 0) - dt);
    const step = thresholdStep(entering, chase.crossing, duration);
    this.heading = entering ? pi : 0;
    this.inside = step.inside;
    this.pos = step.pos;
    if (chase.crossing) return false;
    if (resumeRoute) this.step = this.route.next(this.route.index(entering ? 'reader' : 'exit'));
    chase.through = false;
    chase.last = step.pos;
    chase.checking = 0;
    chase.lost = .01;
    return true;
  }

  override restoreForForecast(source: this) {
    super.restoreForForecast(source);
    this.inside = source.inside;
    this.pursuit = source.pursuit && { ...source.pursuit };
  }
}
