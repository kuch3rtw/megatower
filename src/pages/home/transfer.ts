import plan from './transfer.json';
import lobby from './lobby.json';
import { findPath, type Cell } from '../lab/path';
import { project } from '../lab/camera';
import { ease, mix } from './transit';

export const {cabin,landing,platform,rideSeconds}=plan;
export const floor={columns:landing.columns,rows:landing.rows+platform.span};
export const blocked=Array.from({length:floor.columns*floor.rows},(_,i)=>({x:i%floor.columns,y:Math.floor(i/floor.columns)}))
  .filter(p=>p.y>=landing.rows && (p.x<platform.x || p.x>=platform.x+platform.span));
export function routeTo(from:Cell,to:Cell,avoid?:Cell) {
  return findPath([],from,[{...to,angle:0}],floor,0,avoid ? [...blocked,avoid] : blocked)?.path;
}
export function threshold(technical:boolean) {
  const room=technical ? landing : lobby;
  return project(room,room.lift.x,room.lift.y);
}
export function cabinOffset(technical:boolean) {
  const [u,v]=threshold(technical), [a,b]=project(cabin,0,cabin.rows);
  return {x:u-a,y:v-b};
}
export function boardPoint(technical:boolean,amount:number) {
  const {lift}=technical ? landing : lobby;
  const t=ease(Math.max(0,Math.min(1,(amount-.24)/.76)));
  return {x:lift.x+t*cabin.stop.x, y:mix(lift.y,lift.y-cabin.rows+cabin.stop.y,t)};
}

// Shared pivot for the last frame on the landing and the first warehouse frame.
export function dockCamera(w:number,h:number) {
  const scale=Math.min(w/910,(h-42)/780,1);
  return {x:w/2,y:(h-42)/2+90*scale,scale};
}

export function returnCell(offset:Cell) {
  const d=(platform.span-1)/2;
  return {x:platform.x+d+offset.x,y:platform.y+d+offset.y};
}
