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
