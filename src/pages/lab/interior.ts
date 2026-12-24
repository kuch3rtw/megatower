import type { Room } from './layout';
import { heightUnit, project, dimensions } from './camera';
import plan from './komachi.json';
import { room, passage } from './komachi';
import colourUrl from '../../../art/komachi-room/komachi.webp';
import depthUrl from '../../../art/komachi-room/komachiDepth.png';
import bounds from '../../../art/komachi-room/komachi.bounds.json';

type Frame = typeof bounds;
export function createInterior(room: Room,colourUrl:string,depthUrl:string,bounds: Frame) {
  const { width, height } = dimensions(room);
  const interior = new Image();
  interior.src = colourUrl;
  const depth = new Uint8Array(width * height);

  const interiorReady = (async () => {
    const z = new Image();
    z.src = depthUrl;
    await Promise.all([interior.decode(),z.decode()]);
    if ([interior,z].some(img => img.width !== width || img.height !== height)) throw Error('Room projection mismatch');
    const pen = canvas(width,height);
    pen.drawImage(z,0,0);
    const bytes = pen.getImageData(0,0,width,height).data;
    for (let i=0;i<depth.length;i++) depth[i] = bytes[4*i];
    pen.canvas.width = 0;

  })();

  // shift_scene.py stores (camera distance - 32) * 16. Treat the actor as a
  // vertical plane through its feet, allowing a little room for toes and hands.
  const [,centerY] = project(room,room.columns/2,room.rows/2);
  const cameraZ = (centerY-height/2)/heightUnit;
  const mask = canvas(512,512);
  const pixels = mask.createImageData(512,512);
  function occlude(pen: CanvasRenderingContext2D, x: number, y: number, left: number, top: number) {
    const [,v] = project(room,x,y);
    const foot = 40 - Math.sqrt(3/8)*(x+y-(room.columns+room.rows)/2) + .5*cameraZ;
    const w = pen.canvas.width, h = pen.canvas.height;
    const start = Math.max(0,bounds.left-left), end = Math.min(w,bounds.right-left);
    pixels.data.fill(0);
    for (let j=Math.max(0,bounds.top-top);j<Math.min(h,bounds.bottom-top);j++) {
      const limit = (foot + (top+j-v)/heightUnit*.5 - .24 - 32)*16;
      const row = (top+j)*width+left;
      for (let i=start;i<end;i++) {
        if (depth[row+i] < limit) pixels.data[(j*512+i)*4+3] = 255;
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
  }

  return {interior,interiorReady,occlude,drawRunner,depth};
}

const scene = createInterior(room,colourUrl,depthUrl,bounds);
export const {interior,occlude,drawRunner} = scene;
export const interiorReady = scene.interiorReady.then(prepareJamb);
const {depth} = scene;
const {width,height} = dimensions(room);
function canvas(w:number,h:number) {
  return Object.assign(document.createElement('canvas'), {width:w, height:h}).getContext('2d')!;
}

// The prep counter projects across the lower jamb. Recover the foreground
// once from the room Z pass, including the lip in front of the open portal.
const [edgeX,edgeY] = project(room,0,passage.y+plan.serviceDoor.span);
const lip = canvas(176,288);
function prepareJamb() {
  const x = edgeX-56, y = edgeY-248;
  const {width:w,height:h} = lip.canvas;
  const matte = lip.createImageData(w,h);
  for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
    const d = 32 + depth[(y+j)*width+x+i]/16;
    // Inverse orthographic projection onto the kitchen's X axis.
    const worldX = room.columns/2 + (x+i-width/2)/256 + (y+j-height/2)/512 + (40-d)*Math.sqrt(3/8);
    if (worldX > .27) matte.data[4*(j*w+i)+3] = 255;
  }
  lip.putImageData(matte,0,0);
  lip.globalCompositeOperation = 'source-in';
  lip.drawImage(interior,-x,-y);
}

export function paintJambForeground(ctx:CanvasRenderingContext2D) {
  ctx.drawImage(lip.canvas,edgeX-56,edgeY-248);
}
