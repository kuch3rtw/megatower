// Use viewport pixels so the same gesture works at any camera scale.
export class FurnitureHold {
  private timer?: ReturnType<typeof setTimeout>;
  private x = 0;
  private y = 0;

  start(x: number, y: number, select: () => void) {
    this.cancel();
    this.x = x;
    this.y = y;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      select();
    },400);
  }

  move(x: number, y: number) {
    if (this.timer === undefined) return false;
    if (Math.hypot(x-this.x,y-this.y) <= 8) return true;
    this.cancel();
    return false;
  }

  cancel() {
    clearTimeout(this.timer);
    this.timer = undefined;
  }
}
