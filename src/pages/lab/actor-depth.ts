import type { PoseDepth } from './depth';

const files = import.meta.glob<string>('../../../art/komachi-depth/*.png',{ eager:true,import:'default' });
type Sheet = {width:number; pixels:Uint8Array};
const sheets = new Map<string,Sheet>();

// Convert one sheet at a time to a single byte per sample. No readback in the animation loop.
export async function loadDepth(keys:Iterable<string>) {
  const scratch = document.createElement('canvas');
  const ctx = scratch.getContext('2d',{willReadFrequently:true})!;
  for (const key of keys) {
    if (sheets.has(key)) continue;
    const image = new Image();
    image.src = files['../../../art/komachi-depth/'+key+'.png'];
    await image.decode();
    const {width,height} = image;
    scratch.width = width;
    scratch.height = height;
    ctx.drawImage(image,0,0);
    const rgba = ctx.getImageData(0,0,width,height).data;
    const pixels = new Uint8Array(width*height);
    for (let i=0;i<pixels.length;i++) pixels[i]=rgba[4*i];
    sheets.set(key,{width,pixels});
  }
  scratch.width=0;
}

export function poseDepth(key:string,tile:number,lift=0,mirror=false):PoseDepth {
  const sheet = sheets.get(key)!;
  const width = sheet.width/8;
  const height = width===192 ? 248 : 232;
  return {...sheet,offset:Math.floor(tile/8)*height*sheet.width+(tile%8)*width,
    mirror, lift, shift:0};
}

export function visitorDepth(key:string,lift:number,mirror:boolean) {
  const [look,pose,angle] = key.split('_');
  // Seated poses along Y use the same mirrored X sprite and depth.
  const source = mirror ? (angle==='0' ? '90' : '270') : angle;
  return poseDepth(look+'_'+source,Number(pose),lift,mirror);
}

export function movingDoor(step:number,left:number,top:number) {
  return {...sheets.get('door_'+step)!,left,top};
}

// The legacy colour sheet contains the entire fridge. Composite only the
// moving panel and the opening it leaves behind, never its feet or sides.
const panels = new WeakMap<HTMLImageElement,HTMLCanvasElement>();
export function doorPanel(image:HTMLImageElement,step:number) {
  const cached = panels.get(image);
  if (cached) return cached;
  const {width,height} = image;
  const panel = Object.assign(document.createElement('canvas'),{width,height});
  const ctx = panel.getContext('2d')!;
  const closed = sheets.get('door_0')!.pixels;
  const open = sheets.get('door_'+step)!.pixels;
  const matte = ctx.createImageData(width,height);
  for (let i=0;i<open.length;i++) {
    if (closed[i]===255 && open[i]===255) continue;
    // Cover the antialiased edge of the original closed panel as well.
    for (let row=i-width;row<=i+width;row+=width) {
      for (let j=row-1;j<=row+1;j++) matte.data[j*4+3]=255;
    }
  }
  ctx.putImageData(matte,0,0);
  ctx.globalCompositeOperation='source-in';
  ctx.drawImage(image,0,0);
  panels.set(image,panel);
  return panel;
}

export function releaseActorDepth() {
  sheets.clear();
}
