import { approachWalk } from '../../shared/ren/walk-hold';
import { walkStillOpen } from '../../entities/shift';
import type { Cell } from '../lab/path';
import type { Fixture } from './furnishings';
import { planWalk, walk, type Area, type Exit } from './route';

export type Interaction = Exit | Fixture | 'cook' | 'customer';
type Goal = Interaction | 'floor';
type Route = { steps: Cell[]; goal: Goal };
const empty: readonly Cell[] = [];

// One walk controller per room entry. Moving the planter also starts a new entry.
export class HubWalk {
  private point: Cell;
  private active?: Route;
  private saved?: Route;
  private preview?: { x: number; y: number; steps?: Cell[] };
  private heading = 0;

  constructor(private readonly area: Area, start: Cell, private readonly open = false) {
    this.point = { x: start.x, y: start.y };
  }

  get pos(): Readonly<Cell> { return this.point; }
  get angle() { return this.heading; }
  get path(): readonly Cell[] { return this.active?.steps ?? empty; }
  get moving() { return this.path.length > 0; }
  get paused() { return !!this.saved; }
  get exit() {
    const goal = this.active?.goal;
    return typeof goal === 'object' ? goal : undefined;
  }

  // While traversing an edge, every new route starts at its far end. Only
  // the segment from Ren to that cell changes as the pointer is held.
  private plan(target: Cell) {
    const { x, y } = target;
    if (this.preview && this.preview.x === x && this.preview.y === y) return this.preview.steps;
    const steps = planWalk(this.area, this.point, this.path[0], target, this.open);
    this.preview = { x, y, steps };
    return steps;
  }

  previewPath(target: Cell): readonly Cell[] | undefined {
    return this.plan(target);
  }

  steer(target: Cell, previous?: Cell[]) {
    const direct = this.plan(target);
    if (!direct) return;
    const steps = approachWalk(previous, target, direct,
      (via, avoid) => planWalk(this.area, this.point, this.path[0], via, this.open, avoid),
      (a, b) => walk(this.area, a, b, this.open)?.length === 1, this.path.length ? 1 : 0);
    this.preview = { ...target, steps };
    return steps;
  }

  clearPreview() { this.preview = undefined; }

  go(target: Cell, goal: Goal = 'floor', steps = this.plan(target)) {
    if (!steps) return false;
    this.preview = this.saved = undefined;
    this.active = { steps, goal };
    return true;
  }

  stop() {
    if (!this.moving) return false;
    this.saved = this.active;
    this.active = this.preview = undefined;
    return true;
  }

  cancel() {
    this.active = this.saved = this.preview = undefined;
  }

  resume() {
    if (!this.saved || !walkStillOpen(this.point, this.saved.steps,
      (a, b) => walk(this.area, a, b, this.open))) return false;
    this.active = this.saved;
    this.saved = this.preview = undefined;
    return true;
  }

  // Consume the goal exactly once, including interactions already within reach.
  advance(dt: number, quiet: boolean): Goal | undefined {
    if (!this.active) return;
    const { steps, goal } = this.active;
    const next = steps[0];
    if (next) {
      const dx = next.x - this.point.x, dy = next.y - this.point.y;
      const distance = Math.hypot(dx, dy), step = dt * (quiet ? 1.56 : 2.7);
      this.heading = Math.atan2(dx, dy);
      if (step < distance) {
        this.point.x += dx * step / distance;
        this.point.y += dy * step / distance;
        return;
      }
      this.point.x = next.x;
      this.point.y = next.y;
      steps.shift();
      this.preview = undefined;
      if (steps.length) return;
    }
    this.active = undefined;
    return goal;
  }
}
