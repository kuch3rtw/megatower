import { dimensions, project } from '../lab/camera';
import { depthPlane } from '../lab/depth';
import { rooms } from './route';
import { stool, type FurnitureAction } from './furnishings';
import plan from './quarters.json';

const urls = import.meta.glob('../../../art/home/{locker[0-8],homeStool}*.{webp,png}', {eager:true,import:'default',query:'?url'});
const room=rooms[0];
const {width}=dimensions(room);
const side=384;
function surface() {
  return Object.assign(document.createElement('canvas'),{width:side,height:side}).getContext('2d')!;
}
async function layer(name:string) {
  const source='../../../art/home/'+name;
  const [image,z]=[source+'.webp',source+'Depth.png'].map(key=>Object.assign(new Image(),{src:urls[key] as string}));
  await Promise.all([image.decode(),z.decode()]);
  const pen=surface();
  pen.drawImage(z,0,0);
  const bytes=pen.getImageData(0,0,side,side).data;
  return {image,depth:Uint8Array.from({length:side*side},(_,i)=>bytes[i*4])};
}
const layers:Awaited<ReturnType<typeof layer>>[]=[];
export const furnitureReady=Promise.all(['homeStool',...Array.from({length:9},(_,i)=>'locker'+i)].map(layer))
  .then(result=>layers.push(...result));

// Rebase each isolated Z pass to the room camera before clipping against
// the desk apron or the locker. Only rebuild the mask on a moving frame.
function movingLayer() {
  const pen=surface(), mask=surface(), pixels=mask.createImageData(side,side);
  let last='';
  return (ctx:CanvasRenderingContext2D,depth:Uint8Array,id:number,x:number,y:number,z:number) => {
    const [u,v]=project(room,x,y,z), left=Math.round(u-side/2), top=Math.round(v-side/2);
    const key=[left,top,id].join('/');
    if (key!==last) {
      const part=layers[id];
      const shift=depthPlane(room,x,y)(v,'body').foot-8*z-128;
      for(let j=0;j<side;j++) for(let i=0;i<side;i++) {
        const k=j*side+i;
        pixels.data[4*k+3]=depth[(top+j)*width+left+i]+1<part.depth[k]+shift ? 255 : 0;
      }
      mask.putImageData(pixels,0,0);
      pen.clearRect(0,0,side,side);
      pen.drawImage(part.image,0,0);
      pen.globalCompositeOperation='destination-out';
      pen.drawImage(mask.canvas,0,0);
      pen.globalCompositeOperation='source-over';
      last=key;
    }
    ctx.drawImage(pen.canvas,left,top);
  };
}
const leaf=movingLayer(), seat=movingLayer();
export function furnishings(ctx:CanvasRenderingContext2D,depth:Uint8Array,state:Readonly<Pick<FurnitureAction, 'door' | 'slide'>>) {
  const [x,y,z]=plan.hinge;
  leaf(ctx,depth,1+Math.round(state.door*8),x-.43,y+.43,z);
  const sy=stool.park+state.slide*(stool.out-stool.park);
  const [u,v]=project(room,stool.x,sy);
  ctx.save();
  ctx.fillStyle='#06152280';
  ctx.beginPath();
  ctx.ellipse(u,v,65,32,0,0,Math.PI*2);
  ctx.fill();
  ctx.restore();
  seat(ctx,depth,0,stool.x,sy,0);
}
