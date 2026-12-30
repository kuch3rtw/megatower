import { RoomLens, blendRooms } from '../../shared/ren/room-camera';
import { centerU, centerV } from './projection';

type Point = { x: number; y: number };
type Frame = Point & { width: number; height: number };
export type Bounds = {
  left: number; top: number; right: number; bottom: number;
  // Decorative margins in render pixels. A room without them fits in full.
  roof?: number;
  rim?: number;
};
type SceneSpace = { top: number; bottom: number };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const gap = 10;
export function fitScale(width:number,available:number,total:number,span:number,extent:number,roof=0,rim=0) {
    return Math.min(
      Math.max(1, width - 4) / (span - 2 * rim),
      Math.max(1, available - gap) / (extent - roof),
      Math.max(1, total - gap) / extent,
    );
}

// Drawing and hit testing use the same transform. Manual pan is relative to
// the fitted scene, separate from the translation between two local grids.
export class RoomCamera {
  w = 1;
  h = 1;
  private readonly lens = new RoomLens();
  get shifted() { return this.lens.shifted; }
  get zoom() { return this.lens.zoom; }
  get s() { return this.lens.scale; }
  set s(value: number) { this.lens.scale = value; }
  readonly pivotV = centerV;
  private travel = { x: 0, y: 0 };
  private from: Bounds;
  private to: Bounds;
  constructor(initial: Bounds) {
    this.from = this.to = initial;
  }
  private progress = 0;
  private offset?: Point;
  private base = { x: 0, y: 0, scale: 1, width: 1, height: 1 };
  get x() { return this.cx + this.lens.x + this.base.x * this.zoom + this.travel.x; }
  get y() { return this.cy + this.lens.y + this.base.y * this.zoom + this.travel.y; }
  followDoor(dx: number, dy: number) {
    this.travel.x = dx;
    this.travel.y = dy;
  }
  frame: Frame = { x: 0, y: 0, width: 1, height: 1 };
  private space: SceneSpace = { top: 0, bottom: 1 };
  // The arc replaces the context row on phones, without changing projection.
  arcBottom = 0;
  get arcFrame(): Frame {
    const f = this.frame;
    return { x: f.x, y: f.y, width: f.width, height: Math.max(f.height, this.arcBottom - f.y) };
  }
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
  fit(w: number, h: number, frame: Frame, space?: SceneSpace) {
    this.w = w;
    this.h = h;
    this.frame = frame;
    this.space = space ?? { top: frame.y, bottom: frame.y + frame.height };
    this.reframe();
  }

  private overview(bounds: Bounds) {
    const { width, y } = this.frame;
    const span = bounds.right - bounds.left, extent = bounds.bottom - bounds.top;
    const { roof = 0, rim = 0 } = bounds;

    // Fit the playable part below the HUD. A narrow roof can also occupy
    // unused header space, but the complete silhouette must fit vertically.
    const bottom = this.space.bottom - gap;
    const scale = fitScale(width,bottom-y,bottom-this.space.top,span,extent,roof,rim);
    const top = Math.max(this.space.top, y - roof * scale) + gap;
    const half = extent * scale / 2;
    const center = Math.max(top + half, Math.min(this.h / 2, bottom - half));
    return {
      x: (centerU - (bounds.left + bounds.right) / 2) * scale,
      y: (centerV - (bounds.top + bounds.bottom) / 2) * scale + center - (this.h / 2 + this.cy),
      scale, width: span * scale, height: extent * scale,
    };
  }

  focus(from: Bounds, to = from, progress = 0, offset?: Point) {
    if (from === this.from && to === this.to && progress === this.progress && offset === this.offset) return;
    this.from = from;
    this.to = to;
    this.progress = progress;
    this.offset = offset;
    this.reframe();
  }

  private reframe() {
    // Interpolate completed fits. Fitting interpolated bounds instead changes
    // velocity abruptly when the limiting axis switches during a lift ride.
    const a = this.overview(this.from), b = this.overview(this.to), t = this.progress;
    // Interpolate in the first room's coordinates. The far endpoint uses
    // its final scale so zooming can't bend the path of the shared door.
    this.base = {
      ...blendRooms(a,b,t,this.offset),
      width: mix(a.width, b.width, t), height: mix(a.height, b.height, t),
    };
    this.lens.set(this.frame, this.base, this.zoom);
  }

  scale(z: number, from?: Point, to = from) {
    this.lens.set(this.frame, this.base, z, from, to);
    if (z === 1 && !from) this.lens.center();
  }
  easePan(fraction: number) {
    this.lens.easePan(fraction);
    // Exponential easing never reaches zero on its own. Finish in CSS pixels.
    if (Math.hypot(this.lens.x, this.lens.y) < .1) this.lens.center();
  }
  pan(dx: number, dy: number) {
    this.lens.pan(this.frame, this.base, dx, dy);
  }
}
