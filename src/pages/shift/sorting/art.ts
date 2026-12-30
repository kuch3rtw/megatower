import { readDepthPass, floorMaskFromDepth } from '../../../shared/ren/depth';
import { project, heightUnit } from '../projection';
import { type Area } from './layout';
import plan from './layout.json';
import parts from '../../../../art/shift/sorting/parts.json';
import sorting from '../../../../art/shift/sorting/sorting.bounds.json';
import vault from '../../../../art/shift/sorting/vault.bounds.json';

const urls = import.meta.glob<string>('../../../../art/shift/sorting/*.{webp,png}',{eager:true,import:'default'});
export async function image(name:string) {
  const sprite = new Image();
  sprite.src = urls['../../../../art/shift/sorting/'+name];
  await sprite.decode();
  return sprite;
}

const [width,height] = plan.raster;
export function origin(id:Area) {
  const [x,y,z] = plan.rooms[id].camera;
  const p = project({x,y,z});
  return {u:p.u-width/2,v:p.v-height/2,depth:p.depth-40};
}

// Moving freight and the service door are drawn separately from the deck.
export async function loadLayers(id:Area) {
  const offset = origin(id);
  const depth = readDepthPass(await image(id+'Depth.png'));
  // Freight replaces the idle platforms, so clip it against the fixed scenery only.
  const scenery = id === 'sorting' ? depth.pixels.slice() : depth.pixels;
  for(const [name,part] of Object.entries(parts)) {
    if (part.room !== id) continue;
    if (!['transfer','leaf_1','leaf1'].includes(name)) continue;
    const [x,y,z]=part.at;
    const p=project({x,y,z:z+.6});
    const pass=await image(name+'Depth.png');
    const left=Math.round(p.u-offset.u-pass.width/2);
    const top=Math.round(p.v-offset.v-pass.height/2);
    const local=readDepthPass(pass).pixels;
    const bias=Math.round((p.depth-offset.depth-40)*16);
    for(let i=0;i<local.length;i++) {
      if(local[i]===255) continue;
      const k=left+i%pass.width+(top+Math.floor(i/pass.width))*width;
      const d=local[i]+bias;
      if(d<=depth.pixels[k]+1) depth.pixels[k]=d;
    }
  }
  const floor=document.createElement('canvas');
  floorMaskFromDepth(floor,depth.pixels,width,height,{v:height/2+plan.rooms[id].camera[2]*heightUnit,
    depth:40+plan.rooms[id].camera[2]*.5});
  const rect = id==='sorting' ? sorting : vault;
  const bounds = {left:rect.left+offset.u, right:rect.right+offset.u,
    top:rect.top+offset.v,bottom:rect.bottom+offset.v};
  return {depth,scenery,offset,bounds,floor};
}
