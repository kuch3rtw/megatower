import { createSilhouette } from '../../../shared/ren/tap';
import { groundContact } from '../../../shared/ren/walk';
import { readDepthPass } from '../../../shared/ren/depth';
import { depthPlane } from '../../lab/depth';
import { project } from '../../lab/camera';
import type { Cell } from '../../lab/path';
import { createStage } from '../../shift/figures';
import { readKit } from '../../shift/kit';
import { RenMotion } from '../../shift/ren-motion';
import { ductAnchor, stageScale, type DuctFrame } from '../duct';
import { loadDuct, releaseDuct } from '../duct-view';
import { rooms } from '../route';
import { origins } from '../transit';
import runnerUrl from '../../../../art/shift/runner.bin?url';
import quartersDepth from '../../../../art/home/quartersDepth.png';
import { interior } from './backdrops';
import contactUrl from '../../../../art/home/contact.bin?url';
import { seatHeights } from '../../lab/komachi.json';
import type { Brush, HubFrame, DiningView } from './frame';

type RunnerView = Pick<HubFrame, 'time' | 'angle' | 'quiet' | 'carrying' | 'furniture' | 'movement' | 'trip' | 'scale' | 'left' | 'top'>;

// A lying actor spans several tiles. Test the actual mesh against the mattress
// instead of treating the whole body as a vertical plane through the feet.
async function bunkDepth() {
  const image=new Image();
  image.src=quartersDepth;
  await image.decode();
  return readDepthPass(image,0,0,stageScale);
}

export function createRunner(view: RunnerView) {
  const contact = new RenMotion({loadout:[],armored:false});
  const motion = new RenMotion(readKit());
  const silhouette = createSilhouette();
  const ground = Object.assign(document.createElement('canvas'), { width: 240, height: 120 }).getContext('2d')!;
  let stage: Awaited<ReturnType<typeof createStage>> | undefined;

  async function load(signal: AbortSignal) {
    const [depth, bunk] = await Promise.all([loadDuct(),bunkDepth()]);
    stage = await createStage([runnerUrl,contactUrl], undefined, 384, depth, bunk, signal);
  }
  function release() {
    releaseDuct();
    stage = undefined;
  }
  function travel(p: Cell, heading: number, moving: boolean) {
    motion.update(view.time, heading, p, moving, view.quiet, undefined, view.carrying);
    return stage!(0, motion.bones, motion.yaw);
  }
  function duct(vent: DuctFrame) {
    motion.update(view.time, vent.angle, vent.p, false, view.quiet, vent.pose, view.carrying);
    return stage!(0, motion.bones, motion.yaw, ductAnchor(vent), true);
  }
  function draw(ctx: Brush, index: number, feet: Cell) {
    const { furniture, scale, trip } = view;
    const pose = furniture.current ? furniture.pose : undefined;
    const x = feet.x - origins[index].x + .5 + (pose?.dx ?? 0);
    const y = feet.y - origins[index].y + .5 + (pose?.dy ?? 0);
    const scene = interior(index);
    const [u, v] = project(rooms[index], x, y);
    const atDoor=rooms[index].exits.some(exit=>exit.x===view.movement.pos.x && exit.y===view.movement.pos.y);
    groundContact(ground, scale * 4/3, pose || trip || view.movement.exit || atDoor ? 'transparent' : undefined);
    const gx = Math.round(u - ground.canvas.width/2), gy = Math.round(v - ground.canvas.height/2);
    scene.occlude(ground, x, y, gx, gy, 'floor');
    ctx.drawImage(ground.canvas, gx, gy);
    motion.update(view.time, view.angle*(1-(pose?.turn ?? 0)), feet, !!trip || (!pose && view.movement.moving), view.quiet, pose, view.carrying);
    let visible;
    if (furniture.current==='bunk') {
      const depth=32+depthPlane(rooms[index],x,y)(v,'body').foot/16;
      const anchor={u:u*stageScale,v:v*stageScale,depth};
      visible=stage!(0,motion.bones,motion.yaw,anchor,false,false,0,0,true);
      ctx.drawImage(visible,Math.round(u-256),Math.round(v-304/stageScale),512,512);
    } else {
      visible=scene.drawRunner(ctx,stage!(0,motion.bones,motion.yaw),x,y);
    }
    // Komachi uses 256 px per tile, the warehouse uses 192.
    if (!trip) silhouette.paint(visible, view.left + (u - 256)*scale, view.top + (v - 304*4/3)*scale, 512*scale);
  }
  function drawCarrier(ctx:Brush, frame:NonNullable<DiningView['carrier']>) {
    const {x,y,sit,angle,alpha}=frame;
    if (!alpha) return;
    const seat=sit ? {sit,height:seatHeights.bench,desk:false,crouch:0,reach:0,slide:0,door:0} : undefined;
    contact.update(view.time,angle*Math.PI/180,frame,!sit,false,seat,true);
    const [u,v]=project(rooms[2],x,y);
    ctx.save();
    ctx.globalAlpha*=alpha;
    groundContact(ground,view.scale*4/3,'transparent');
    const left=Math.round(u-120), top=Math.round(v-60);
    const scene=interior(2);
    scene.occlude(ground,x,y,left,top,'floor');
    ctx.drawImage(ground.canvas,left,top);
    const visible=scene.drawRunner(ctx,stage!(1,contact.bones,contact.yaw),x,y);
    cover(visible,Math.round(u-256),Math.round(v-304*4/3),ctx.globalAlpha);
    ctx.restore();
  }
  function cover(frame: HTMLCanvasElement | HTMLImageElement, x: number, y: number, alpha: number) {
    const { left, top, scale } = view;
    silhouette.cover(frame, left + x*scale, top + y*scale, frame.width*scale, frame.height*scale, alpha);
  }
  return { load, release, travel, duct, draw, drawCarrier, cover, silhouette };
}

export type Runner = ReturnType<typeof createRunner>;
