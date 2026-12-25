import plan from './duct.json';
import bounds from '../../../art/home/homeDuct.bounds.json';
import { project } from '../lab/camera';
import { fitScale } from '../shift/camera';
import { rooms, type Exit } from './route';
import { ease, framing, mix, world, type Crossing } from './transit';

const ends: Partial<Record<number,Exit>> = {
  0:{...plan.quarters,to:3,label:'Лаз в холл',duct:true},
  3:{...plan.lobby,to:0,label:'Лаз домой',duct:true},
};
export const hatch = (i:number) => ends[i];
export function ductTrip(from:number) {
  const door = ends[from]!;
  const to = door.to;
  return {from,to,elapsed:0,duct:true,start:world(from,door),end:world(to,ends[to]!)};
}

// The same two tangents and quarter circle as the swept Blender profile.
const {start,end} = ductTrip(0);
const r = plan.radius;
const a = end.y-start.y-r;
const b = a+r*Math.PI/2;
export const length = b+end.x-start.x-r;
export function channelAt(distance:number) {
  if (distance<=a) return {x:start.x,y:start.y+distance,heading:0};
  if (distance>=b) return {x:end.x-(length-distance),y:end.y,heading:Math.PI/2};
  const heading = (distance-a)/r;
  return {x:start.x+r*(1-Math.cos(heading)),y:end.y-r*(1-Math.sin(heading)),heading};
}

const descent = 1.46;
const travel = length/2.5;
export const ductTime = 2*descent + travel;
const ramp = (t:number) => ease(Math.max(0,Math.min(1,t)));
const [cx,cy] = project(rooms[1],(start.x+end.x+1)/2,(start.y+end.y+1)/2,-plan.depth);
const centerX = cx+(bounds.left+bounds.right-plan.shaft[0])/2;
const centerY = cy+(bounds.top+bounds.bottom-plan.shaft[1])/2;

export function ductFrame(trip:Crossing,w:number,h:number) {
  const {elapsed} = trip;
  const side = elapsed<ductTime/2 ? trip.from : trip.to;
  const edge = Math.min(elapsed,ductTime-elapsed);
  const open = ramp(edge/.32);
  const drop = ramp((edge-.28)/(descent-.28));
  const crawl = ramp((edge-descent+.18)/.42);
  const t = Math.max(0,Math.min(1,(elapsed-descent)/travel));
  const smooth = (n:number) => n*n/.16;
  const stroke = length*(t<.08 ? smooth(t) : t>.92 ? .92-smooth(1-t) : t-.04)/.92;
  const {x,y,heading} = channelAt(trip.from===0 ? stroke : length-stroke);
  const z = -plan.depth*drop;
  const [u,v] = project(rooms[1],x+.5,y+.5,z);
  const base = framing(side,w,h);
  const available = h-42-Math.max(10,h*.1);
  const scale = fitScale(w-16,available,available,bounds.right-bounds.left,bounds.bottom-bounds.top);
  // Interpolate projected offsets, as in RoomCamera. Once below, both ends
  // are always visible and the camera no longer moves with the actor.
  const s = mix(base.scale,scale,drop);
  const blend = scale*drop/s;
  const view = {x:mix(base.x,centerX,blend),y:mix(base.y,centerY,blend),scale:s};
  const pose = {drop,height:-z,crawl,stroke};
  const angle = crawl>.2 ? heading+(trip.from===0 ? 0 : Math.PI) : side===0 ? -Math.PI/2 : Math.PI;
  return {view,side,open,p:{x,y},u,v,cx,cy,pose,angle};
}

// The duct bake is centred halfway between the ladder feet. The stage uses
// 192 px tiles instead of 256 px, while camera distances stay in metres.
export const stageScale = 192/256;
export function ductAnchor(f:DuctFrame) {
  const along = f.p.x+f.p.y-(start.x+start.y+end.x+end.y)/2;
  return {
    u:(f.u-f.cx+plan.shaft[0]/2)*stageScale,
    v:(f.v-f.cy+plan.shaft[1]/2)*stageScale,
    depth:40-Math.sqrt(3/8)*along-(plan.depth-f.pose.height)/2,
  };
}

export type DuctFrame = ReturnType<typeof ductFrame>;
