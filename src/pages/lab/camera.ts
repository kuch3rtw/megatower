import { stages, type Room } from './layout';
import manifest from '../../../art/komachi-room/manifest.json';

const [width, height] = manifest.tilePx;
const originY = 527;
export const heightUnit = 156.76734;

export function dimensions({columns,rows}: Room) {
  return {width:192+(columns+rows)*width/2, height:originY+(columns+rows)*height/2+96};
}

export function project(room: Room, x: number, y: number, z = 0): [number, number] {
  return [96 + room.rows*width/2 + (x-y)*width/2, originY + (x+y)*height/2 - z*heightUnit];
}

// Pan is relative to the original kitchen, independent of the current canvas bounds.
const base = dimensions(stages[0]);
const [origin] = project(stages[0],0,0);
export function canvasOffset(room: Room, scale: number) {
  return {left:(origin-base.width/2-project(room,0,0)[0])*scale, top:-base.height/2*scale};
}

export function centered(room: Room, scale: number) {
  const offset = canvasOffset(room,scale);
  const bounds = dimensions(room);
  return {x:-offset.left-bounds.width*scale/2, y:-offset.top-bounds.height*scale/2};
}

export function constrain(level: number, scale: number, w: number, h: number, x: number, y: number) {
  // Growing the room must never invalidate a camera position from a smaller stage.
  let left = 0, right = 0, top = 0, bottom = 0;
  for (const room of stages.slice(0,level+1)) {
    const center = centered(room,scale);
    const bounds = dimensions(room);
    const dx = Math.max(0,(bounds.width*scale-w)/2);
    const dy = Math.max(0,(bounds.height*scale-h)/2);
    left = Math.min(left,center.x-dx);
    right = Math.max(right,center.x+dx);
    top = Math.min(top,center.y-dy);
    bottom = Math.max(bottom,center.y+dy);
  }
  return {x:Math.min(right,Math.max(left,x)), y:Math.min(bottom,Math.max(top,y))};
}

export type Obstacle = {left:number; top:number; right:number; bottom:number};

// Find the closest free 76 × 40 hit area above the object, measured in screen pixels.
export function markerPosition(px:number, py:number, width:number, height:number, occupied:Obstacle[]) {
  if (px < 0 || px > width || py < -32 || py > height) return;
  const target = Math.max(40,py-4);
  const xs = [px,...occupied.flatMap(r => [r.left-40,r.right+40])];
  const ys = [target,...occupied.flatMap(r => [r.top-2,r.bottom+42])];
  let best: {x:number;y:number} | undefined;
  let distance = Infinity;
  for (const candidate of xs) {
    const x = Math.max(38,Math.min(width-38,candidate));
    for (const y of ys) {
      if (y < 40 || y > height || Math.abs(x-px)>55 || Math.abs(y-target)>62) continue;
      const d = Math.hypot(x-px,y-target);
      if (d >= distance || occupied.some(r => x+38>r.left && x-38<r.right && y>r.top && y-40<r.bottom)) continue;
      best = {x,y};
      distance = d;
    }
  }
  return best;
}
