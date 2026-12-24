import { dimensions, project } from '../lab/camera';
import type { Cell } from '../lab/path';
import { rooms } from './route';

// The landing belongs to the quarters. Its outer edge is the kitchen wall.
export const origins = [
  { x: -rooms[0].columns, y: rooms[1].exits[0].y - rooms[0].exits[0].y },
  { x: 0, y: 0 },
  { x: rooms[1].exits[1].x - rooms[2].exits[0].x, y: rooms[1].rows },
];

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

// The leaf is already retracted at the quarters threshold. Only the hall
// end of a crossing needs a slide, reversed when walking back to quarters.
export function serviceOpening(index: number, pos: Cell, trip?: Crossing) {
  if (trip) {
    if (Math.max(trip.from,trip.to) !== 1) return 0;
    const t = trip.elapsed / duration;
    const hallTime = trip.from === 1 ? t : 1-t;
    return ease(Math.max(0, Math.min(1, hallTime/.27)));
  }
  if (index !== 0) return 0;
  const door = rooms[0].exits[0];
  const distance = Math.hypot(pos.x-door.x,Math.min(0,pos.y-door.y));
  return ease(Math.max(0,Math.min(1,1.8-distance)));
}

export function shopOpening(index:number, pos:Cell, trip?:Crossing) {
  if (trip && Math.max(trip.from,trip.to) === 2) {
    const t = trip.elapsed/duration;
    return ease(Math.max(0,Math.min(1,(trip.from === 2 ? t : 1-t)/.27)));
  }
  if (index!==1 || trip) return 0;
  const door = rooms[1].exits[1];
  const distance = Math.hypot(Math.max(0,door.x-pos.x,pos.x-door.x-1),pos.y-door.y);
  return ease(Math.max(0,Math.min(1,1.8-distance)));
}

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
  const t = ease(trip.elapsed/duration);
  // Bend the camera path towards the threshold so Ren stays near the
  // centre even when the adjoining rooms have very different footprints.
  const follow = 4*t*(1-t);
  const p = position(trip);
  const [u,v] = project(rooms[1],p.x+.5,p.y+.5,1);
  return {
    x: mix(mix(a.x,b.x,t),u,follow*.76),
    y: mix(mix(a.y,b.y,t),v,follow*.76),
    scale: mix(a.scale,b.scale,t)*(1+follow*.18)
  };
}
