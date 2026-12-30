import { createSightOverlay, type SightCell } from '../../shared/ren/sight-cells';
import plan from '../shift/sorting/layout.json';
import parts from '../../../art/shift/sorting/parts.json';
import { image, origin, loadLayers } from '../shift/sorting/art';
import { project } from '../shift/projection';

import { readDepthPass } from '../../shared/ren/depth';

// One cell projects to (96,48) in Shift and (1/√2,1/√8) in the mission.
export const unit = Math.SQRT1_2 / 96;
const zero = project({x:0,y:0,z:0});
type Part = keyof typeof parts;
type Context = CanvasRenderingContext2D;

export function placement(anchor:{u:number,v:number}, width:number,height:number) {
  return [(anchor.u-zero.u)*unit,(anchor.v-zero.v)*unit,width*unit,height*unit] as const;
}

async function room(id:'sorting'|'vault'|'vaultFront') {
  const [lit,dark] = await Promise.all([image(id+'.webp'),image(id+'Dark.webp')]);
  const rect = placement(origin(id==='vaultFront'?'vault':id),lit.width,lit.height);
  return (g:Context,dim:boolean) => g.drawImage(dim ? dark : lit,...rect);
}

// The well is baked at half resolution. Its posts must meet the trestles
// even during a camera handoff, so draw it in the same world coordinates.
async function liftWell() {
  const sprite = await image('shaft.webp');
  const {camera:[x,y,z], size, scale} = plan.shaft;
  const centre = project({x,y,z});
  const span = size / scale;
  const rect = placement({u:centre.u-span/2, v:centre.v-span/2},span,span);
  const cx = rect[0]+rect[2]/2, cy = rect[1]+rect[3]/2;
  const radius = rect[2]/2;
  let haze:CanvasGradient | undefined;
  return (g:Context) => {
    if (!haze) {
      haze = g.createRadialGradient(cx,cy,0,cx,cy,radius);
      haze.addColorStop(0,'#06182b40');
      haze.addColorStop(.55,'#05132475');
      haze.addColorStop(.98,'#030b15');
    }
    g.drawImage(sprite,...rect);
    g.fillStyle = haze;
    g.fillRect(...rect);
  };
}

export async function loadScene() {
  const [sorting,vault] = await Promise.all([loadLayers('sorting'),loadLayers('vault')]);
  return {sorting,vault};
}
export type Layers = Awaited<ReturnType<typeof loadScene>>;

// Clip each parcel against the same scanner posts and crossbar as Ren.
// Cache the stopped pose during manual inspection.
async function cargo(name:Part) {
  const pass = readDepthPass(await image(name+'Depth.png'));
  const tile = document.createElement('canvas');
  tile.width = pass.width;
  tile.height = pass.height;
  const ctx = tile.getContext('2d',{willReadFrequently:true})!;
  let last = '';
  return (sprite:HTMLImageElement, scene:Layers['sorting'], anchor:{u:number,v:number}, depth:number) => {
    const left = Math.round(anchor.u-scene.offset.u);
    const top = Math.round(anchor.v-scene.offset.v);
    const bias = Math.round((depth-scene.offset.depth-40)*16);
    const key = [scene.offset.u,left,top,bias].join();
    if (key === last) return tile;
    last = key;
    ctx.clearRect(0,0,tile.width,tile.height);
    ctx.drawImage(sprite,0,0);
    const rgba = ctx.getImageData(0,0,tile.width,tile.height);
    for (let i=0;i<pass.pixels.length;i++) {
      if (pass.pixels[i] === 255) continue;
      const k = left+i%tile.width+(top+Math.floor(i/tile.width))*scene.depth.width;
      const overlap = pass.pixels[i]+bias-scene.scenery[k];
      if (overlap > 1) rgba.data[4*i+3] = 0;
    }
    ctx.putImageData(rgba,0,0);
    return tile;
  };
}

export async function loadDeck(layers:Promise<Layers>) {
  const sprites = {} as Record<Part,HTMLImageElement>;
  const masks = new Map<Part,Awaited<ReturnType<typeof cargo>>>();
  const masked = ['carriage','jaw_1','jaw1','requestLight','K_17','districtcargo','carrier','transfer','riser','port_1','port1','dispatch','optics','opticsPass','opticsReject',
    'indicator','indicatorLocked','turnArm','cctv','cctvLive','tally','tallyLive'] as const;
  const [sorting,vault,vaultFront,scene,shaft] = await Promise.all([
    room('sorting'),room('vault'),room('vaultFront'),layers,liftWell(),
    ...masked.map(async name => masks.set(name,await cargo(name))),
    ...Object.keys(parts).map(async name => { sprites[name as Part]=await image(name+'.webp'); }),
  ]);
  function part(g:Context,name:Part,[x,y,z]=parts[name].at) {
    const sprite=sprites[name];
    // Same camera target as the isolated Blender depth pass.
    const p=project({x,y,z:z+.6});
    const anchor={u:p.u-sprite.width/2,v:p.v-sprite.height/2};
    const mask = masks.get(name);
    // Keep the frame in front of the trailing edge until the case clears the port.
    const [insideX,portY] = plan.line.exception[2];
    const inside = parts[name].room==='vault' || (name==='K_17' && x<=insideX && y<=portY);
    const source = mask ? mask(sprite,inside ? scene.vault : scene.sorting,anchor,p.depth) : sprite;
    g.drawImage(source,...placement(anchor,sprite.width,sprite.height));
  }
  const overlays = [scene.sorting, scene.vault].map(({floor,offset,depth}) => {
    const rect = placement(offset,depth.width,depth.height);
    const overlay = createSightOverlay(floor, p => {
      const {u,v} = project({...p,z:0});
      return {u:u-offset.u, v:v-offset.v};
    });
    return (g:Context, cells:SightCell[]) => {
      const canvas = overlay(cells);
      if (canvas) g.drawImage(canvas,...rect);
    };
  });
  return {sorting,vault,vaultFront,shaft,part,overlays};
}
