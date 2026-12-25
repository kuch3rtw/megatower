import plan from './transfer.json';
import { project, dimensions } from '../lab/camera';
import { dockCamera, boardPoint, cabinOffset, cabin, threshold, landing, platform } from './transfer';
import { ease, mix } from './transit';
import { groundContact } from '../../shared/ren/walk';
import { showWalk } from './guidance';
import type { Cell } from '../lab/path';
import lobby from './lobby.json';
import leavesUrl from '../../../art/home/liftLeaves.webp';
import cabinUrl from '../../../art/home/liftCabin.webp';
import deckUrl from '../../../art/home/transferDeck.webp';
import platformUrl from '../../../art/shift/platform.webp';
import railingUrl from '../../../art/shift/railing.webp';

type Brush=CanvasRenderingContext2D;
const image=(src:string)=>Object.assign(new Image(),{src});
const leaves=image(leavesUrl), car=image(cabinUrl);
export const liftReady=leaves.decode();
const service=[new Image(),new Image(),new Image()];
export function loadLanding() {
  return Promise.all([deckUrl,platformUrl,railingUrl].map((src,i)=>{
    service[i].src=src;
    return service[i].decode();
  }));
}
export function releaseLanding() { for (const img of service) img.removeAttribute('src'); }
export function reloadLift() {
  leaves.src=leavesUrl;
  car.src=cabinUrl;
  return Promise.all([leaves.decode(),car.decode(),loadLanding()]);
}
export function releaseLift() {
  releaseLanding();
  for(const img of [car,leaves]) img.removeAttribute('src');
}

export function liftDoors(c:Brush,technical=false,open=0) {
  const [u,v]=threshold(technical), [a,b]=plan.doors.pivot;
  const center=u+cabin.columns*64;
  for(const side of [-1,1]) {
    const shift=side*open*130;
    c.save();
    c.beginPath();
    c.rect(center-28+(side===1 ? shift : -145),v-b,145-Math.abs(shift),leaves.height);
    c.clip();
    c.drawImage(leaves,center-a+shift,v+64-b+shift/2);
    c.restore();
  }
}

const deckCenter=project(landing,platform.x+platform.span/2,platform.y+platform.span/2);
const smooth=(t:number)=>ease(Math.max(0,Math.min(1,t)));
const contact=Object.assign(document.createElement('canvas'),{width:240,height:120}).getContext('2d')!;
export type TravelView={
  technical:boolean; boarding:number; ride:number; docking:number;
  transition?:boolean; pos:Cell; path:Cell[]; preview?:Cell[];
};
export function drawTravel(c:Brush,state:TravelView,drawLobby:()=>void,runner:CanvasImageSource) {
  const {technical,boarding,ride,docking,pos,path,preview}=state;
  const room=technical ? landing : lobby;
  const {clientWidth:w,clientHeight:h}=c.canvas;
  const {width,height}=dimensions(room);
  const offset=cabinOffset(technical);
  const cab=dimensions(cabin);
  const [du,dv]=deckCenter;
  const zoom=smooth(boarding);
  const base=technical ? Math.min(w/(width+40),(h-42)/(height+390),1) : Math.min(w/(width-120),(h-42)/height,1);
  const scale=mix(mix(base,Math.min(w/810,(h-42)/955,1),zoom),dockCamera(w,h).scale,docking);
  const x=mix(mix(width/2,offset.x+cab.width/2,zoom),du,docking);
  const y=mix(mix(height/2+(technical ? 184 : 0),offset.y+cab.height/2,zoom),dv-90,docking);
  const bob=ride ? Math.sin(2*Math.PI*ride)*44*(technical ? -1 : 1) : 0;
  c.save();
  c.translate(w/2,(h-42)/2);
  c.scale(scale,scale);
  c.translate(-x,-y+bob);
  const p=boarding ? boardPoint(technical,boarding) : pos;
  const [u,v]=project(room,p.x+.5,p.y+.5);
  const drawRen=()=>{
    if (!docking) {
      groundContact(contact,scale*4/3,boarding || state.transition || !path.length ? 'transparent' : undefined);
      c.drawImage(contact.canvas,u-120,v-60);
    }
    c.drawImage(runner,u-256,v-304*4/3,512,512);
  };
  if (boarding) {
    c.save();
    c.globalAlpha=smooth(boarding*3);
    c.drawImage(car,offset.x,offset.y);
    c.restore();
  }
  const behind=boarding>0 && p.y<-.5;
  if (behind) drawRen();
  c.save();
  c.globalAlpha=(1-smooth((boarding-.44)/.43))*(1-docking);
  if (c.globalAlpha>0) {
    if (technical) c.drawImage(service[0],0,0);
    else drawLobby();
    liftDoors(c,technical,smooth(boarding/.3));
  }
  c.restore();
  const platformLayer=(img:HTMLImageElement)=>{
    const a=img.width*4/3,b=img.height*4/3;
    c.drawImage(img,du-a/2,dv-b/2,a,b);
  };
  if (technical && boarding<.9) {
    c.save();
    c.globalAlpha=1-smooth((boarding-.44)/.43);
    platformLayer(service[1]);
    c.restore();
    if (!boarding && !state.transition) showWalk(c,room,undefined,scale,pos,path,preview);
  }
  if (!behind) drawRen();
  if (technical && boarding<.9) {
    c.save();
    c.globalAlpha=1-smooth((boarding-.44)/.43);
    platformLayer(service[2]);
    c.restore();
  }
  c.restore();
  return {scale,x,y};
}
export function rideSky(c:Brush,ride:number,technical:boolean) {
  if (!ride) return;
  const {clientWidth:w,clientHeight:h}=c.canvas;
  const offset=(technical ? 1 : -1)*ease(ride)*h*3;
  c.save();
  c.globalAlpha=Math.sin(Math.PI*ride);
  const reach=Math.min(w*.44,Math.min(w/810,(h-42)/955,1)*378);
  for (const x of [w/2-reach,w/2+reach]) {
    const steel=c.createLinearGradient(x-9,0,x+9,0);
    ['#0b1722','#45728d','#1b3a51','#091726','#688a97','#0d263b'].forEach((color,i)=>steel.addColorStop(i/5,color));
    c.fillStyle=steel;
    c.fillRect(x-9,0,18,h);
    for(let i=-1;i<Math.ceil(h/112)+1;i++) {
      const y=i*112+offset%112;
      c.fillStyle='#071426';
      c.fillRect(x-11,y+59,22,18);
      c.fillStyle='#335364';
      c.fillRect(x-10,y+60,20,3);
      c.fillStyle='#59e4fa';
      c.shadowColor='#08cfee';
      c.shadowBlur=9;
      c.fillRect(x-2,y,4,52);
      c.shadowBlur=0;
      c.fillStyle='#efaa66';
      c.fillRect(x-8,y+65,16,5);
    }
  }
  c.restore();
}
export const cabinReady=car.decode();
