export interface FrameClock {
  request(callback: FrameRequestCallback): number;
  cancel(id: number): void;
}

const browserClock: FrameClock = {
  request: callback => requestAnimationFrame(callback),
  cancel: id => cancelAnimationFrame(id),
};

// A frame returns true while animation is continuous. Input can wake a sleeping loop.
export class FrameLoop {
  private pending?: number;
  private last?: number;
  private active = false;

  constructor(
    private readonly render: (now: number, dt: number) => boolean,
    private readonly clock: FrameClock = browserClock,
  ) {}

  start() {
    this.active = true;
    this.invalidate();
  }

  stop() {
    this.active = false;
    if (this.pending !== undefined) this.clock.cancel(this.pending);
    this.pending = this.last = undefined;
  }

  invalidate() {
    if (this.active && this.pending === undefined) this.pending = this.clock.request(this.frame);
  }

  private frame = (now: number) => {
    this.pending = undefined;
    const dt = this.last === undefined ? 0 : Math.min(.1, (now - this.last) / 1000);
    const continuous = this.render(now, dt);
    this.last = continuous ? now : undefined;
    if (continuous) this.invalidate();
  };
}
