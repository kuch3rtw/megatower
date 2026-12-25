import depthUrl from '../../../art/home/homeDuctDepth.png';
import { readDepthPass, floorMaskFromDepth } from '../../shared/ren/depth';
import { clipHatch, ladderOpacity, paintLevels } from '../../shared/ren/levels';
import planterUrl from '../../../art/home/ventPlanter.webp';
import plan from './duct.json';
import { hatch, stageScale, type DuctFrame } from './duct';
import { planterCell, rooms } from './route';
import { project, heightUnit } from '../lab/camera';
import rimUrl from '../../../art/home/ventRim.webp';
import grateUrl from '../../../art/home/ventGrate.webp';
import ductUrl from '../../../art/home/homeDuct.webp';

const images = Array.from({length:5},()=>new Image());
const [rim,grate,channel,planter,depth] = images;
const floor = document.createElement('canvas');
const mask = document.createElement('canvas').getContext('2d',{willReadFrequently:true})!;
export async function loadDuct() {
  await Promise.all([rimUrl,grateUrl,ductUrl,planterUrl,depthUrl].map((src,i)=>{
    images[i].src=src;
    return images[i].decode();
  }));
  const pass = readDepthPass(depth,0,0,stageScale);
  floorMaskFromDepth(floor,pass.pixels,pass.width,pass.height,{v:pass.height/2,depth:40});
  contact.canvas.width=246;
  mask.canvas.width = planter.width;
  mask.canvas.height = planter.height;
  mask.drawImage(planter,0,0);
  return pass;
}
type Brush = CanvasRenderingContext2D;

export function drawHatch(c:Brush,i:number,open:number) {
  const door = hatch(i);
  if (!door) return;
  const [u,v] = project(rooms[i],door.x+.5,door.y+.5);
  const a = plan.opening*128;
  c.save();
  c.translate(u,v);
  c.drawImage(rim,-rim.width/2,-rim.height/2);
  if (open<1) {
    if (open>0) {
      c.beginPath();
      c.moveTo(-a,0);
      c.lineTo(0,-a/2-6);
      c.lineTo(a,0);
      c.lineTo(0,a/2);
      c.clip();
    }
    c.drawImage(grate,-grate.width/2-a*open,-grate.height/2-a*open/2);
  }
  c.restore();
}

export function plantFrame(i:number,slide:number) {
  const door = planterCell(rooms[i],slide);
  if (!door) return;
  const x = door.x+.5, y = door.y+.5;
  const [u,v] = project(rooms[i],x,y);
  const left = u-planter.width/2, top = v-planter.height/2;
  return {depth:x+y, left,top, image:planter, hit:(px:number,py:number)=>
    mask.getImageData(Math.floor(px-left),Math.floor(py-top),1,1).data[3]>80};
}

const contact = Object.assign(document.createElement('canvas'),{width:246,height:124}).getContext('2d')!;
const buffer = document.createElement('canvas').getContext('2d')!;
export function drawDuct(display:Brush,f:DuctFrame,room:(c:Brush)=>void,runner:CanvasImageSource) {
  const {u,v,cx,cy,pose} = f;
  let c = display;
  const layer = (alpha:number,paint:()=>void)=>{
    if (alpha<=0) return;
    if (alpha>=1) return paint();
    const {width,height} = display.canvas;
    if (buffer.canvas.width!==width || buffer.canvas.height!==height) {
      buffer.canvas.width=width;
      buffer.canvas.height=height;
    }
    buffer.resetTransform();
    buffer.clearRect(0,0,width,height);
    buffer.setTransform(display.getTransform());
    c = buffer;
    paint();
    c = display;
    c.save();
    c.resetTransform();
    c.globalAlpha = alpha;
    c.drawImage(buffer.canvas,0,0);
    c.restore();
  };
  const drawRen = () => c.drawImage(runner,u-256,v-304*4/3,512,512);
  paintLevels(pose.drop,layer,()=>{
    c.drawImage(channel,cx-channel.width/2,cy-channel.height/2);
    c.save();
    c.globalAlpha = ladderOpacity(pose.drop);
    if (pose.drop===1) {
      contact.clearRect(0,0,246,124);
      contact.save();
      contact.translate(123,62);
      contact.scale(1,.5);
      const shadow=contact.createRadialGradient(0,0,0,0,0,123);
      shadow.addColorStop(0,'#020913dc');
      shadow.addColorStop(1,'#02091300');
      contact.fillStyle=shadow;
      contact.fillRect(-123,-123,246,246);
      contact.restore();
      contact.save();
      contact.globalCompositeOperation='destination-in';
      const k = stageScale/2;
      contact.drawImage(floor,(u-cx-123)*k+floor.width/2,(v-cy-62)*k+floor.height/2,
        246*k,124*k,0,0,246,124);
      contact.restore();
      c.drawImage(contact.canvas,u-123,v-62);
    }
    drawRen();
    c.restore();
  },()=>{
    room(c);
    return c;
  },()=>{
    c.save();
    clipHatch(c,u,v-pose.height*heightUnit,plan.opening*128,512);
    drawRen();
    c.restore();
  });
}

export function releaseDuct() {
  for(const image of [rim,grate,channel,planter,depth]) image.removeAttribute('src');
  for(const canvas of [floor,mask.canvas,contact.canvas,buffer.canvas]) canvas.width=0;
}
