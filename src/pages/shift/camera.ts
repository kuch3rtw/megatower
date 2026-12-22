import { centerV } from './projection';
import { liftDrop } from './game';
type Point = { x: number; y: number };
type Frame = Point & { width: number; height: number };
const limit = (value: number, max: number) => Math.max(-max, Math.min(max, value));

// All drawing and hit testing use the full canvas. Only the framing and
// pan limits depend on the free rectangle between the HUD panels.
export class RoomCamera {
  w = 1;
  h = 1;
  zoom = 1;
  s = 1;
  x = 0;
  y = 0;
  frame: Frame = { x: 0, y: 0, width: 1, height: 1 };
  contains(p: Point) {
    const { x, y, width, height } = this.frame;
    return p.x >= x && p.x <= x + width && p.y >= y && p.y <= y + height;
  }
  // Keep the 52 × 52 touch target in the playable area, clear of the
  // guard's head. At the top edge of a zoomed view use the open side.
  theftPrompt(guard: Point, ren: Point, alert: boolean) {
    const { x, y, width, height } = this.frame;
    const right = x + width;
    const bottom = y + height;
    const visible = (p: Point) => p.x >= x && p.x <= right && p.y >= y && p.y - 260 * this.s <= bottom;
    const feet = visible(guard) ? guard : ren;
    if (!visible(feet)) return;
    const head = feet.y - 260 * this.s;
    const top = head - 55 - (alert ? 32 * this.s + 13 : 0);
    const side = top < y;
    const dx = feet.x - (x + width / 2);
    const offset = side ? (dx < 0 ? 1 : -1) * (32 + 70 * this.s) : 0;
    const left = Math.round(Math.max(x + 4, Math.min(right - 56, feet.x + offset - 26)));
    return {
      left,
      top: Math.round(Math.max(y, Math.min(bottom - 52, side ? head : top))),
      side,
    };
  }
  private get cx() {
    return this.frame.x + this.frame.width / 2 - this.w / 2;
  }
  private get cy() {
    return this.frame.y + this.frame.height / 2 - this.h / 2;
  }
  fit(w: number, h: number, frame: Frame) {
    const dx = (this.x - this.cx) / this.s,
      dy = (this.y - this.cy) / this.s;
    this.w = w;
    this.h = h;
    this.frame = frame;
    this.x = this.cx + dx * this.s;
    this.y = this.cy + dy * this.s;
    this.scale(this.zoom);
  }
  // Keep the entire car visible on short screens, then frame the playable floor.
  private extent = 2080;
  private readonly span = 1640;
  readonly pivotV = centerV;
  followLift(height: number, reveal = 0) {
    const extent = 1580 + 500 * Math.min(1, Math.max(reveal, -height / liftDrop));
    if (this.extent === extent) return;
    this.extent = extent;
    this.scale(this.zoom);
  }
  scale(z: number, from?: Point, to = from) {
    this.zoom = Math.max(1, Math.min(2.45, z));
    const s = Math.min(this.frame.width / this.span, this.frame.height / this.extent) * this.zoom;
    const ax = from ? from.x - this.w / 2 : this.cx,
      ay = from ? from.y - this.h / 2 : this.cy;
    this.x = (to ? to.x - this.w / 2 : ax) + ((this.x - ax) * s) / this.s;
    this.y = (to ? to.y - this.h / 2 : ay) + ((this.y - ay) * s) / this.s;
    this.s = s;
    this.pan(0, 0);
  }
  pan(dx: number, dy: number) {
    const margin = Math.min(32, (this.zoom - 1) * 100);
    this.x =
      this.cx +
      limit(this.x + dx - this.cx, Math.max(0, (this.span / 2) * this.s - this.frame.width / 2 + margin));
    this.y =
      this.cy +
      limit(this.y + dy - this.cy, Math.max(0, this.extent * 0.5 * this.s - this.frame.height / 2 + margin));
  }
}
