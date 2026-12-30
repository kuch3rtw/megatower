import { RoomLens, blendRooms } from '../../shared/ren/room-camera';
import { dimensions, project } from '../lab/camera';
import type { Cell } from '../lab/path';
import { rooms } from './route';

// Each landing ends at the next room's wall, exactly one step between cell centres.
export const origins = [{x:0,y:0}];
for (let i=1;i<rooms.length;i++) {
  const a = rooms[i-1].exits.find(e=>e.to===i)!;
  const b = rooms[i].exits.find(e=>e.to===i-1)!;
  const east = a.x === rooms[i-1].columns-1;
  origins.push({x:origins[i-1].x+a.x-b.x+Number(east),y:origins[i-1].y+a.y-b.y+Number(!east)});
}

export function world(i: number, p: Cell) {
  return { x: origins[i].x + p.x, y: origins[i].y + p.y };
}

// Local image top left in the common isometric projection.
export const offsets = rooms.map((room, i) => {
  const [u,v] = project(room,0,0);
  const [x,y] = project(rooms[1],origins[i].x,origins[i].y);
  return { x: x-u, y: y-v };
});

export const ease = (t: number) => t*t*(3-2*t);
export const mix = (a: number, b: number, t: number) => a+(b-a)*t;
export const duration = 1.32;

export function crossing(from: number, to: number) {
  const a = rooms[from].exits.find(e => e.to === to)!;
  const b = rooms[to].exits.find(e => e.to === from)!;
  const start = world(from, a), end = world(to, b);
  return { from, to, start, end, elapsed: 0 };
}
export type Crossing = ReturnType<typeof crossing>;

export function position(trip: Crossing) {
  const t = ease(Math.max(0, Math.min(1, (trip.elapsed/duration-.1)/.8)));
  return { x: mix(trip.start.x,trip.end.x,t), y: mix(trip.start.y,trip.end.y,t) };
}

function opening(front:number, index:number, pos:Cell, trip?:Crossing) {
  if (trip) {
    if (Math.max(trip.from,trip.to) !== front) return 0;
    const t = trip.elapsed/duration;
    return ease(Math.max(0,Math.min(1,(trip.from === front ? t : 1-t)/.27)));
  }
  if (index !== front-1) return 0;
  const door = rooms[index].exits.find(e=>e.to===front)!;
  const east = door.x === rooms[index].columns-1;
  const dx = pos.x-door.x, dy = pos.y-door.y;
  const distance = Math.hypot(Math.max(0,-dx,dx-Number(!east)),Math.max(0,-dy,dy-Number(east)));
  return ease(Math.max(0,Math.min(1,1.8-distance)));
}

export const serviceOpening = opening.bind(null,1);
export const diningOpening = opening.bind(null,2);
export const shopOpening = opening.bind(null,3);

export function framing(i: number, w: number, h: number) {
  const {width,height} = dimensions(rooms[i]);
  return {
    x: offsets[i].x + width/2, y: offsets[i].y + height/2,
    scale: Math.min(w/(width-120), (h-42)/height, 1)
  };
}

export function camera(i: number, trip: Crossing | undefined, w: number, h: number) {
  const a = framing(i,w,h);
  if (!trip) return a;
  const b = framing(trip.to,w,h);
  if (trip.elapsed <= 0) return a;
  if (trip.elapsed >= duration) return b;
  const t = ease(trip.elapsed/duration);
  // Bend the camera path towards the threshold so Ren stays near the
  // centre even when the adjoining rooms have very different footprints.
  const follow = 4*t*(1-t);
  const p = position(trip);
  const [u,v] = project(rooms[1],p.x+.5,p.y+.5,1);
  const projected = (f: typeof a) => ({x:f.x*f.scale, y:f.y*f.scale, scale:f.scale});
  const base = blendRooms(projected(a),projected(b),t);
  return {
    x: mix(base.x/base.scale,u,follow*.76),
    y: mix(base.y/base.scale,v,follow*.76),
    scale: base.scale*(1+follow*.18)
  };
}

// Manual offsets belong to the source room. Fade them out before the far
// threshold, including when a duct supplies the automatic camera.
export class HubCamera {
  private readonly lens = new RoomLens();
  get zoom() { return this.lens.zoom; }
  get manual() { return this.lens.manual; }
  private frame = { x:0, y:0, width:1, height:1 };
  private fit = { width:1, height:1, scale:1 };

  resize(index:number, w:number, h:number) {
    if (w <= 0 || h <= 42) return;
    const {scale} = framing(index,w,h);
    const size = dimensions(rooms[index]);
    this.frame = { x:0, y:0, width:w, height:h-42 };
    this.fit = { width:size.width*scale, height:size.height*scale, scale };
    this.lens.set(this.frame,this.fit,this.lens.zoom);
  }
  scale(z:number, from?:Cell, to?:Cell) {
    this.lens.set(this.frame,this.fit,z,from,to);
    if (z === 1 && !from) this.lens.center();
  }
  pan(dx:number, dy:number) { this.lens.pan(this.frame,this.fit,dx,dy); }
  apply(view:ReturnType<typeof framing>, elapsed=0) {
    const fade = 1-ease(Math.min(1,elapsed/(duration*.75)));
    return this.lens.apply(view,fade);
  }
}
