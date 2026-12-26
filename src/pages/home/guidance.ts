import { walkTrace, previewTrace, previewTarget, floorRing, walkColor, destinationRadius } from '../../shared/ren/walk';
import { dimensions, project } from '../lab/camera';
import { depthPlane } from '../lab/depth';
import type { Cell } from '../lab/path';
import type { Room } from '../lab/layout';

// Sample the baked Z pass once, as for the mission's floor overlays.
const masks = new WeakMap<Room,HTMLCanvasElement>();
function furnitureMask(room:Room, depth:Uint8Array) {
  const cached = masks.get(room);
  if (cached) return cached;
  const {width,height} = dimensions(room);
  const mask = document.createElement('canvas');
  mask.width = width/2;
  mask.height = Math.ceil(height/2);
  const c = mask.getContext('2d')!;
  const pixels = c.createImageData(mask.width,mask.height);
  const plane = depthPlane(room,0,0);
  for (let y=0;y<mask.height;y++) {
    const {floorLimit} = plane(2*y,'floor');
    for (let x=0;x<mask.width;x++) {
      if (depth[2*(y*width+x)] < floorLimit) pixels.data[4*(y*mask.width+x)+3] = 255;
    }
  }
  c.putImageData(pixels,0,0);
  masks.set(room,mask);
  return mask;
}

const layer = document.createElement('canvas').getContext('2d')!;
export function showWalk(ctx:CanvasRenderingContext2D, room:Room, depth:Uint8Array|undefined,
  scale:number, pos:Cell, path:readonly Cell[], steps?:readonly Cell[], selecting = false) {
  if (!path.length && !steps) return;
  const {width,height} = dimensions(room);
  const screen = (cell:Cell) => {
    const [u,v] = project(room,cell.x+.5,cell.y+.5);
    return {x:u*scale,y:v*scale};
  };
  const w = Math.round(width/2), h = Math.ceil(height/2);
  if (layer.canvas.width!==w || layer.canvas.height!==h) {
    layer.canvas.width=w;
    layer.canvas.height=h;
  }
  layer.clearRect(0,0,w,h);
  layer.save();
  layer.scale(.5/scale,.5/scale);
  if (steps) layer.globalAlpha = .3;
  const start = screen(pos);
  const end = walkTrace(layer,start,path,screen);
  layer.globalAlpha = 1;
  const target = steps && previewTrace(layer,start,steps,screen);
  layer.restore();
  if (depth) {
    layer.save();
    layer.globalCompositeOperation = 'destination-out';
    layer.globalAlpha = .8;
    layer.drawImage(furnitureMask(room,depth),0,0);
    layer.restore();
  }
  ctx.drawImage(layer.canvas,0,0,w*2,h*2);
  if (selecting) return;
  // Keep the selected cell legible even when the approach runs behind a table.
  ctx.save();
  ctx.scale(1/scale,1/scale);
  if (target) previewTarget(ctx,target);
  else if (end) floorRing(ctx,end,destinationRadius*scale*4/3,walkColor);
  ctx.restore();
}

export function releaseGuidance(rooms:Room[]) {
  for (const room of rooms) {
    const mask=masks.get(room);
    if (mask) mask.width=0;
    masks.delete(room);
  }
  layer.canvas.width=0;
}
