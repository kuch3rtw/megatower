type Point = { x: number; y: number };
type Frame = Point & { width: number; height: number };
type Limits = { left:number; right:number; top:number; bottom:number };
type Fit = { width:number; height:number; scale:number; limits?:Limits };
const clamp = (x:number, min:number, max:number) => Math.max(min, Math.min(max,x));

// Offsets are measured in the room's projection, relative to its fitted
// centre. Pixel coordinates are only used at the pointer/render boundary.
export class RoomLens {
  zoom = 1;
  dx = 0;
  dy = 0;
  scale = 1;

  get x() { return -this.dx * this.scale; }
  get y() { return -this.dy * this.scale; }
  get shifted() { return this.dx !== 0 || this.dy !== 0; }
  get manual() { return this.shifted || this.zoom !== 1; }
  center() { this.dx = this.dy = 0; }
  reset() {
    this.center();
    this.scale /= this.zoom;
    this.zoom = 1;
  }
  easePan(fraction:number) {
    this.dx *= 1 - fraction;
    this.dy *= 1 - fraction;
  }

  set(frame:Frame, fit:Fit, zoom:number, from?:Point, to=from) {
    const previous = fit.scale * this.zoom;
    this.zoom = clamp(zoom,.85,2.5);
    this.scale = fit.scale * this.zoom;
    if (from && to) {
      // The point under the pointer before zoom stays under it afterwards.
      const cx = frame.x + frame.width/2, cy = frame.y + frame.height/2;
      this.dx = this.dx + (from.x-cx)/previous - (to.x-cx)/this.scale;
      this.dy = this.dy + (from.y-cy)/previous - (to.y-cy)/this.scale;
    }
    this.pan(frame,fit,0,0);
  }

  pan(frame:Frame, fit:Fit, dx:number, dy:number) {
    const limit = (extent:number, available:number) => {
      const span = extent * this.zoom;
      return (Math.max(0,(span-available)/2) + Math.min(span,available)*.38)/this.scale;
    };
    const x = limit(fit.width,frame.width), y = limit(fit.height,frame.height);
    const {left,right,top,bottom} = fit.limits ?? {left:-x,right:x,top:-y,bottom:y};
    this.dx = clamp(this.dx - dx/this.scale,left,right);
    this.dy = clamp(this.dy - dy/this.scale,top,bottom);
  }

  // The destination owns its own fitted camera. Fade the source room's
  // manual adjustments while the automatic camera moves through the door.
  apply(view:Point & {scale:number}, weight:number) {
    return {
      x:view.x + this.dx*weight,
      y:view.y + this.dy*weight,
      scale:view.scale*(1+(this.zoom-1)*weight),
    };
  }
}

// Blend translations in screen space, so even a change of fit scale keeps
// the common threshold on a straight line. The offset is in render pixels.
export function blendRooms(a: Point & {scale:number}, b: Point & {scale:number}, t:number, offset?:Point) {
  const mix = (x:number,y:number) => x + (y-x)*t;
  return {
    x: mix(a.x, b.x - (offset?.x ?? 0)*b.scale),
    y: mix(a.y, b.y - (offset?.y ?? 0)*b.scale),
    scale: mix(a.scale,b.scale),
  };
}

// Use the outer edges of floor cells in the room's projection. Corridors
// and adjoining floors never contribute to the resting camera centre.
export function floorCentre(rectangles: readonly (readonly number[])[],
  project: (cell: [number, number]) => readonly number[]): Point {
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const [x0,x1,y0,y1] of rectangles) {
    for (const x of [x0-.5,x1+.5]) for (const y of [y0-.5,y1+.5]) {
      const [u,v] = project([x,y]);
      left = Math.min(left,u);
      right = Math.max(right,u);
      top = Math.min(top,v);
      bottom = Math.max(bottom,v);
    }
  }
  if (!Number.isFinite(left+right+top+bottom)) throw Error('Invalid area floor');
  return {x:(left+right)/2, y:(top+bottom)/2};
}

type Area<Cell> = {
  centre: Point;
  // Optional resting composition in render pixels, shared by drawing and gesture anchoring.
  compose?(width:number, height:number, scale:number): {scale:number; shiftY:number};
  exits?: readonly (Point & {radius:number})[];
  limits?: Limits;
  contains(cell: Cell): boolean;
};
type Passage<Cell> = {
  from: number;
  to: number;
  // Fraction along this passage in the authored direction, in either
  // direction of travel. Undefined when the route doesn't use it.
  progress(pos: Cell, route: readonly Cell[], active: number): number | undefined;
};
type Cover = { hiddenIn: number; clearAt: number };

// Area ownership changes at the threshold. Framing and removable layers
// can start changing earlier, and reverse if the player turns back.
export class AreaCamera<Cell> {
  private readonly areas: readonly Area<Cell>[];
  private readonly passages: readonly Passage<Cell>[];
  private readonly covers: Record<string,Cover>;
  private readonly lens = new RoomLens();
  private source = 0;
  private destination = 0;
  private fraction = 0;
  private current = 0;
  private owner = 0;

  constructor(areas: readonly Area<Cell>[], passages: readonly Passage<Cell>[],
    covers: Record<string,Cover> = {}) {
    this.areas = areas;
    this.passages = passages;
    this.covers = covers;
  }

  get active() { return this.current; }
  get settled() { return this.weight(this.current) === 1; }
  get manual() {
    return {dx:this.lens.dx, dy:this.lens.dy, zoom:this.lens.zoom, room:this.owner};
  }
  reset(area: number) {
    this.source = this.destination = this.current = area;
    this.fraction = 0;
    this.home();
  }
  home() {
    this.lens.reset();
    this.owner = this.current;
  }
  weight(area: number) {
    if (area === this.source) return 1-this.fraction;
    return area === this.destination ? this.fraction : 0;
  }
  opacity(group: string) {
    const {hiddenIn,clearAt} = this.covers[group];
    return 1-clamp(this.weight(hiddenIn)/clearAt,0,1);
  }
  update(pos: Cell, route: readonly Cell[], dt: number) {
    const previous = this.current;
    const inside = this.areas.findIndex(area => area.contains(pos));
    if (inside >= 0) this.current = inside;
    let target = this.current === this.destination ? 1 : 0;
    for (const link of this.passages) {
      if (link.from !== this.current && link.to !== this.current) continue;
      const progress = link.progress(pos,route,this.current);
      if (progress === undefined) continue;
      if (this.source !== link.from || this.destination !== link.to) {
        if (this.weight(previous) !== 1) continue;
        this.source = link.from;
        this.destination = link.to;
        this.fraction = previous === link.to ? 1 : 0;
      }
      target = clamp(progress,0,1);
      break;
    }
    // A short passage can be crossed entirely within a simulation tick.
    if (this.current !== this.source && this.current !== this.destination) {
      this.source = previous;
      this.destination = this.current;
      this.fraction = 0;
      target = 1;
    } else if (this.source === this.destination) return;
    this.fraction += clamp(target-this.fraction,-dt*5,dt*5);
    if (this.weight(this.current) > 1-1e-5) {
      this.fraction = this.current === this.destination ? 1 : 0;
      if (this.owner !== this.current) this.home();
    }
  }

  // Keep the entire hit area of a return passage accessible. Only zoom
  // changes here: exits do not pull the centre towards the adjacent room.
  private fit(index: number, width: number, height: number, scale: number) {
    const area = this.areas[index];
    const {exits, compose} = area;
    let centre = area.centre;
    if (compose && width>0 && height>0) {
      const view = compose(width,height,scale);
      scale = view.scale;
      centre = {x:centre.x,y:centre.y-view.shiftY/scale};
    }
    for (const exit of exits ?? []) {
      scale = Math.min(scale,
        width / (2*(Math.abs(exit.x-centre.x)+exit.radius)),
        height / (2*(Math.abs(exit.y-centre.y)+exit.radius)));
    }
    return {...centre, scale};
  }
  frame(width: number, height: number, scale: number) {
    const t = this.fraction ** 2 * (3-2*this.fraction);
    const a = this.fit(this.source,width,height,scale);
    const b = this.fit(this.destination,width,height,scale);
    return this.lens.apply(blendRooms(a,b,t),this.owner === this.source ? 1-t : t);
  }
  adjust(width: number, height: number, scale: number, ratio: number, from: Point, to: Point) {
    if (!this.settled) return;
    const fit = this.fit(this.current,width,height,scale);
    this.lens.set({x:0,y:0,width,height},
      {width,height,scale:fit.scale,limits:this.areas[this.current].limits},this.lens.zoom*ratio,from,to);
  }
}
