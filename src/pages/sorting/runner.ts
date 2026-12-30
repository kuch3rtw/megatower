import type { Guard } from '../../entities/shift';
import { Crew, type Operator } from './crew';
import sentinel from '../../../art/shift/sentinel.bin?url';
import mechanic from '../../../art/home/contact.bin?url';
import runner from '../../../art/shift/runner.bin?url';
import { RenMotion } from '../shift/ren-motion';
import { readKit } from '../shift/kit';
import { createStage } from '../shift/figures';
import { depthQueue, propOpacity, upperBodyCover } from '../shift/occlusion';
import { project, heightUnit } from '../shift/projection';
import { unit, type Layers } from './deck';
import plan from '../shift/sorting/layout.json';
import { groundContact } from '../../shared/ren/walk';
import { createSilhouette } from '../../shared/ren/tap';

type Frame = {
  pos:number[]; next?:number[]; heading:number; time:number; low:boolean; dark:boolean;
  switchedAt?:number;
  interception?:{elapsed:number; pickupStart:number};
  carrying:boolean; visible:boolean; scale:number; hole:number[];
  layout: {rail:number[][]; vent:number[][]};
};

const point = ([x,y]:number[]) => ({x,y});
const distance = (a:number[],b:number[]) => Math.hypot(a[0]-b[0],a[1]-b[1]);

export function poseAt({pos,next,hole,layout}: Pick<Frame,"pos"|"next"|"hole"|"layout">) {
  const shaft = next && next[0] !== pos[0] && next[1] !== pos[1];
  if (shaft) {
    // The logical path goes through the duct. The visible body only moves
    // down/up at a hatch, never diagonally across the rooms above ground.
    const [a,b] = layout.vent;
    const here = distance(pos,a) < distance(pos,b) ? a : b;
    const drop = Math.min(1,distance(pos,here)/1.35);
    return {cell:point(here),rise:-2.3*drop,concealed:drop===1,shaft:true,
      action:{drop,height:2.3*drop,crawl:0,stroke:0}};
  }
  const [a,b] = layout.rail;
  const rail = next && pos[1] === a[1] && next[1] === a[1] &&
    (distance(next,a)===0 || distance(next,b)===0) &&
    pos[0]>Math.min(a[0],b[0]) && pos[0]<Math.max(a[0],b[0])
    ? 1-distance(pos,next)/distance(a,b) : undefined;
  const crawl = Math.max(0,1-distance(pos,hole));
  return {cell:point(pos),rise:rail===undefined?0:.94*Math.sin(Math.PI*rail),
    rail,concealed:crawl===1,shaft:false,
    action:crawl ? {crawl,drop:0,height:0,stroke:next && distance(next,hole)===0 ? crawl : 1-crawl} : undefined};
}

export async function createRunner({sorting,vault}: Layers) {
  const stage = await createStage([runner,sentinel,mechanic],sorting.depth,384,undefined,vault.depth);
  const kit = readKit();
  let crew = new Crew();
  let motion = new RenMotion(kit);
  const silhouette = createSilhouette();
  const contact = document.createElement('canvas');
  contact.width=180;
  contact.height=90;
  const layer = contact.getContext('2d')!;

  function draw(g:CanvasRenderingContext2D, state:Frame) {
    const {heading,time,low,dark,carrying,visible,scale,next} = state;
    const {cell,rise,rail,action,shaft,concealed} = poseAt(state);
    silhouette.clear();
    if (concealed) return;
    const scan = state.interception;
    const lifting = scan && scan.elapsed >= scan.pickupStart;
    const effect = state.switchedAt !== undefined ? {
      kind:'scan' as const, p:cell, q:point(plan.controls.disconnect), t:state.switchedAt
    } : scan && {
      p:cell, q:{x:cell.x,y:cell.y-1}, t:time-scan.elapsed+(lifting ? scan.pickupStart : 0),
      ...(lifting ? {kind:'use' as const,item:'case' as const} : {kind:'scan' as const})
    };
    motion.update(time,heading,cell,!!next && !shaft,low,action,carrying,rail,effect);
    paint(g,0,motion,cell,rise,scale,dark,shaft,low,visible?'#ff4933':'#7bffdf');
  }

  function paint(g:CanvasRenderingContext2D, model:0|1|2, actor:{bones:Float32Array,yaw:number},
    cell:{x:number,y:number}, rise:number, scale:number, dark:boolean, shaft:boolean,
    low:boolean, ring:string, second=false) {
    // The mask changes at the physical seam, independently of camera lead.
    const inside = plan.rooms.vault.floor.some(([l,r,t,b]) =>
      cell.x>=l-.5 && cell.x<r+.5 && cell.y>=t-.5 && cell.y<b+.5);
    const {depth,offset,floor} = inside ? vault : sorting;
    const base = project({...cell,z:0});
    const raised = project({...cell,z:rise});
    const anchor = {u:base.u-offset.u, v:raised.v-offset.v, depth:raised.depth-offset.depth};
    const x = (cell.x-cell.y)*Math.SQRT1_2, y = (cell.x+cell.y)*Math.SQRT1_2/2;
    if (!shaft) {
      groundContact(layer,scale*unit/2,ring);
      layer.globalCompositeOperation='destination-in';
      layer.drawImage(floor,(anchor.u-90)/2,(base.v-offset.v-45)/2,90,45,0,0,180,90);
      layer.globalCompositeOperation='source-over';
      g.drawImage(contact,x-90*unit,y-45*unit,180*unit,90*unit);
    }
    const reveal = shaft || model!==0 ? 0 : upperBodyCover(anchor,low,depth.pixels,depth.width);
    const sprite = stage(model,actor.bones,actor.yaw,anchor,false,dark,0,reveal,inside,second);
    const left = x-192*unit, top = y-(304+rise*heightUnit)*unit;
    g.drawImage(sprite,left,top,384*unit,384*unit);
    if (model===0) silhouette.paint(sprite,left,top,384*unit);
  }
  return {
    draw, queue:depthQueue, hit:silhouette.hit, anchor:silhouette.anchor,
    guard(g:CanvasRenderingContext2D, index:number, pt:number[], time:number, scale:number, dark:boolean, npc:Guard) {
      const actor = crew.guards[index];
      actor.update(time,pt,dark,npc);
      paint(g,1,actor,point(pt),0,scale,dark,false,false,'#ff846788',index===1);
    },
    operator(g:CanvasRenderingContext2D, staff:Operator, time:number, scale:number, dark:boolean) {
      crew.updateOperator(time,staff);
      paint(g,2,crew.operator,point(staff.p),0,scale,dark,false,false,'transparent');
    },
    reset() { crew=new Crew(); motion=new RenMotion(kit); silhouette.clear(); },
    actorOpacity(pos:number[],actor:number[],quiet:boolean) {
      return Math.max(.55,propOpacity(point(pos),point(actor),245,50,quiet));
    },
  };
}
