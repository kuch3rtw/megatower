import type { Room } from './layout';
import { depthPlane, poseLimit, type PoseDepth, type Layer } from './depth';
import { project, dimensions } from './camera';
import plan from './komachi.json';
import kitchenUrl from '../../../art/komachi-room/kitchen.webp';
import kitchenZ from '../../../art/komachi-room/kitchenDepth.png';
import kitchenBounds from '../../../art/komachi-room/kitchen.bounds.json';
import { kitchen, room, passage } from './komachi';
import colourUrl from '../../../art/komachi-room/komachi.webp';
import depthUrl from '../../../art/komachi-room/komachiDepth.png';
import bounds from '../../../art/komachi-room/komachi.bounds.json';

type Frame = typeof bounds;
export function createInterior(room: Room,colourUrl:string,depthUrl:string,bounds: Frame) {
  const { width, height } = dimensions(room);
  const interior = new Image();
  let depth = new Uint8Array(0);

  async function load() {
    interior.src = colourUrl;
    const z = new Image();
    z.src = depthUrl;
    await Promise.all([interior.decode(),z.decode()]);
    if ([interior,z].some(img => img.width !== width || img.height !== height)) throw Error('Room projection mismatch');
    depth = new Uint8Array(width * height);
    const pen = canvas(width,height);
    pen.drawImage(z,0,0);
    const bytes = pen.getImageData(0,0,width,height).data;
    for (let i=0;i<depth.length;i++) depth[i] = bytes[4*i];
    pen.canvas.width = 0;

  }
  const interiorReady = load();

  const mask = canvas(512,512);
  const pixels = mask.createImageData(512,512);
  function occlude(pen: CanvasRenderingContext2D, x: number, y: number, left: number, top: number, layer: Layer = 'body', pose?:PoseDepth) {
    const threshold = depthPlane(room,x,y);
    const door = pose?.door;
    const w = pen.canvas.width, h = pen.canvas.height;
    const start = Math.max(0,bounds.left-left), end = Math.min(w,bounds.right-left);
    pixels.data.fill(0);
    for (let j=Math.max(0,bounds.top-top);j<Math.min(h,bounds.bottom-top);j++) {
      const {limit,floorLimit,foot} = threshold(top+j,layer);
      const spriteRow = pose ? pose.offset + ((j+pose.shift)>>1)*pose.width : 0;
      const doorRow = door ? (top+j-door.top)*door.width : -1;
      const row = (top+j)*width+left;
      for (let i=start;i<end;i++) {
        let sample = depth[row+i];
        if (door && doorRow>=0 && doorRow<door.pixels.length) {
          const col = left+i-door.left;
          if (col>=0 && col<door.width) sample = Math.min(sample,door.pixels[doorRow+col]);
        }
        if (sample>=floorLimit) continue;
        const z = pose && j+pose.shift<h ? pose.pixels[spriteRow+((pose.mirror?w-1-i:i)>>1)] : 0;
        if (sample >= (pose && z ? poseLimit(foot,z,pose.lift) : limit)) continue;
        pixels.data[(j*512+i)*4+3] = 255;
      }
    }
    mask.putImageData(pixels,0,0,0,0,w,h);
    pen.save();
    pen.globalCompositeOperation = 'destination-out';
    pen.drawImage(mask.canvas,0,0);
    pen.restore();
  }

  const runner = canvas(512,512);
  function drawRunner(ctx: CanvasRenderingContext2D, frame: CanvasImageSource, x:number, y:number) {
    const [u,v] = project(room,x,y);
    const left = Math.round(u-256), top = Math.round(v-304*4/3);
    runner.clearRect(0,0,512,512);
    runner.drawImage(frame,0,0,512,512);
    occlude(runner,x,y,left,top);
    ctx.drawImage(runner.canvas,left,top);
    return runner.canvas;
  }

  function release() {
    depth=new Uint8Array(0);
    interior.removeAttribute('src');
  }
  return {interior,interiorReady,occlude,drawRunner,get depth(){return depth;},release,load};
}

const diningScene = createInterior(room,colourUrl,depthUrl,bounds);
const kitchenScene = createInterior(kitchen,kitchenUrl,kitchenZ,kitchenBounds);
export const sceneFor = (area: Room) => area.sideLanding ? kitchenScene : diningScene;
function canvas(w:number,h:number) {
  return Object.assign(document.createElement('canvas'), {width:w, height:h}).getContext('2d')!;
}

// Recover foreground furniture over the full door footprint from each Z pass.
// Seated guests are composited separately above this static foreground.
function jamb(area: Room) {
  const {depth,interior} = sceneFor(area);
  const {width,height} = dimensions(area);
  const [u,v] = project(area,0,area.sideLanding ? passage.y : plan.diningDoorY);
  const {frame:[w,h],anchor:[a,b]} = plan.serviceDoor;
  const x = u-a, y = v-b;
  const lip = canvas(w,h);
  const matte = lip.createImageData(w,h);
  for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
    if (x+i<0 || y+j>=height) continue;
    const d = 32 + depth[(y+j)*width+x+i]/16;
    const worldX = area.columns/2 + (x+i-width/2)/256 + (y+j-height/2)/512 + (40-d)*Math.sqrt(3/8);
    if (worldX > .27) matte.data[4*(j*w+i)+3] = 255;
  }
  lip.putImageData(matte,0,0);
  lip.globalCompositeOperation = 'source-in';
  lip.drawImage(interior,-x,-y);
  return (ctx:CanvasRenderingContext2D) => ctx.drawImage(lip.canvas,x,y);
}

const foreground = new Map<ReturnType<typeof createInterior>,ReturnType<typeof jamb>>();
export const interiorReady = Promise.all([diningScene.interiorReady,kitchenScene.interiorReady]).then(() => {
  rebuildJambs();
});
export function rebuildJambs() {
  for (const area of [kitchen,room]) foreground.set(sceneFor(area),jamb(area));
}
export function clearJambs() { foreground.clear(); }

export function paintJambForeground(ctx:CanvasRenderingContext2D, area:Room) {
  foreground.get(sceneFor(area))!(ctx);
}
