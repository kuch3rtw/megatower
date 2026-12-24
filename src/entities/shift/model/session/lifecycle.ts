import type { Outcome } from '../world';

type LiftPhase = {
  readonly departing: boolean;
  readonly ascending: boolean;
  step(dt: number): void;
};

export abstract class SessionLifecycle {
  abstract readonly lift: LiftPhase;
  time = 0;
  started = false;
  outcome: Outcome = '';
  reason = '';

  get locked() { return this.lift.departing || !!this.outcome; }
  start() { this.started = true; }
  win() { this.outcome = 'won'; }
  lose(reason: string) {
    this.outcome = 'lost';
    this.reason = reason;
  }

  // A long frame can contain both a lift landing and the first warehouse step.
  advanceFrame(seconds: number) {
    while (seconds > 0 && !this.outcome && this.started) {
      const dt = Math.min(seconds, 1 / 60);
      this.tick(dt);
      seconds -= dt;
    }
  }

  tick(dt: number) {
    if (this.outcome || !this.started) return;
    if (this.lift.departing || this.lift.ascending) return this.lift.step(dt);
    const before = this.time;
    this.time += dt;
    this.simulate(before, dt);
  }

  restoreProgress(source: Pick<SessionLifecycle, 'time' | 'started' | 'outcome' | 'reason'>) {
    this.time = source.time;
    this.started = source.started;
    this.outcome = source.outcome;
    this.reason = source.reason;
  }

  protected abstract simulate(before: number, dt: number): void;
}
