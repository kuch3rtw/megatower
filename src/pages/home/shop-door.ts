import entry from '../../../art/komachi-room/entrance/entry.json';
import fixedUrl from '../../../art/komachi-room/entrance/fixed.png';
import leafUrl from '../../../art/komachi-room/entrance/slider.png';
import frameUrl from '../../../art/komachi-room/entrance/portal.png';
import { project } from '../lab/camera';
import type { Room } from '../lab/layout';

const [fixed,leaf,frame] = [fixedUrl,leafUrl,frameUrl].map(url => {
  const image = new Image();
  image.src = url;
  return image;
});
export const shopReady = Promise.all([fixed,leaf,frame].map(img => img.decode()));

export function shopDoor(ctx:CanvasRenderingContext2D, room:Room, x:number,y:number, open:number, visibility:number) {
  const [u,v] = project(room,x+entry.span/2,y);
  const slide = entry.travel*open;
  ctx.save();
  ctx.translate(u-entry.wallAnchor[0],v-entry.wallAnchor[1]);
  ctx.globalAlpha *= visibility;
  ctx.drawImage(fixed,0,0);
  ctx.drawImage(leaf,128*slide,64*slide);
  ctx.drawImage(frame,0,0);
  ctx.restore();
}
