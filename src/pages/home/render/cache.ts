// Allocate only on first use. A cache owns at most one full-size surface,
// even while the fridge door or bowl is changing.
export class BackdropCache {
  private surface?: HTMLCanvasElement;
  private door = -1;
  private bowl = false;

  constructor(
    private readonly size: { width: number; height: number },
    private readonly paint: (ctx: CanvasRenderingContext2D, door: number, bowl: boolean) => void,
  ) {}

  get(door = 0, bowl = false) {
    if (!this.surface) this.surface = Object.assign(document.createElement('canvas'), this.size);
    if (door !== this.door || bowl !== this.bowl) {
      this.paint(this.surface.getContext('2d')!, door, bowl);
      this.door = door;
      this.bowl = bowl;
    }
    return this.surface;
  }

  release() {
    if (this.surface) this.surface.width = 0;
    this.surface = undefined;
    this.door = -1;
  }
}
