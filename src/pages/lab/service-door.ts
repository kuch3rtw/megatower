import { paintJambForeground } from './interior';
import plan from './komachi.json';
import passageUrl from '../../../art/komachi-room/servicePassage.webp';
import frameUrl from '../../../art/komachi-room/serviceFrame.webp';
import leafUrl from '../../../art/komachi-room/serviceLeaf.webp';
import { heightUnit, project } from './camera';
import type { Room } from './layout';

const {anchor,span,height,jamb} = plan.serviceDoor;
const casing = new Image(), leaf = new Image(), passage = new Image();
passage.src = passageUrl;
casing.src = frameUrl;
leaf.src = leafUrl;
export const serviceReady = Promise.all([casing.decode(),leaf.decode(),passage.decode()]);
export const opening = { width:128*span, edge:128*jamb, height:height*heightUnit };

// The landing extends back from the common door plane to the quarters.
export function serviceLanding(ctx:CanvasRenderingContext2D, room:Room, x:number, y:number) {
  const [u,v] = project(room,x,y);
  ctx.drawImage(passage,u-anchor[0],v-anchor[1]);
}

export function serviceDoor(ctx: CanvasRenderingContext2D, room:Room, x:number, y:number, open:number, frameAlpha=ctx.globalAlpha) {
  const [u,v] = project(room,x,y);
  const [a,b] = anchor;
  ctx.save();
  ctx.translate(u,v);
  ctx.globalAlpha = frameAlpha;
  if (open < 1) {
    ctx.save();
    if (x !== 0) ctx.globalAlpha *= .36;
    ctx.beginPath();
    ctx.rect(-opening.width,-b,opening.width+opening.edge,plan.serviceDoor.frame[1]);
    ctx.clip();
    const [du,dv] = project(room,x,y+span*open);
    ctx.drawImage(leaf,du-u-a,dv-v-b);
    ctx.restore();
  }
  ctx.drawImage(casing,-a,-b);
  ctx.restore();
  if (x === 0) paintJambForeground(ctx);
}

export function hitsServiceDoor(room:Room,x:number,y:number,u:number,v:number) {
  const [a,b] = project(room,x,y);
  const along = a-u, elevation = b+along/2-v;
  return along >= -8 && along <= opening.width+8 && elevation >= -8 && elevation <= 460;
}
