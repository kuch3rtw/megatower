import { releaseActorDepth, loadDepth, poseDepth, visitorDepth, movingDoor, doorPanel } from './actor-depth';
import { serviceReady } from './service-door';
import { sceneFor, interiorReady } from './interior';
import { komachiLight } from './night';
import { direction, facing } from './path';
import { heightUnit, project } from './camera';
import { kitchenAnchors, sinkOutlet, stoveState } from './kitchen';
import { type Room, keyOf, order, size, specs, type Item } from './layout';
import stool from './stool.png';
import type { Visit } from './guest';
import emptyMeal from '../../../art/komachi-chef/empty-meal.png';
import meal from '../../../art/komachi-chef/meal.png';
import ren from './ren.json';
const guest = { anchorGroundCenter: [192,396], spriteSize: [384,496] };
import type { Chef } from './chef';

const tiles = import.meta.glob<string>([
  '../../../art/komachi-night/{chair/chair_0,chair/chair_180,table/table_90}.png',
  '../../../art/komachi-cold/komachi_0.png',
  '../../../art/komachi-2099/sink/sink_0.png',
  '../../../art/komachi-service/bar/bar_90.png',
  '../../../art/komachi-service/prep/prep_0.png',
], { eager: true, import: 'default' });

const assets = new Map<string, { image: HTMLImageElement; anchor: number[] }>();
export function roomSprite(key: string) { return assets.get(key)!; }
function register(key: string, url: string, anchor: number[]) {
  const image = new Image();
  image.src = url;
  assets.set(key, { image, anchor });
}
for (const [path, url] of Object.entries(tiles)) {
  const key = path.split('/').pop()!.slice(0,-4);
  register(key,url,specs[key].anchorGroundCenter);
}
const assemblyFrames = import.meta.glob<string>([
  '../../../art/komachi-service/prep/assembly/*.png',
  '../../../art/komachi-service/prep/portion/portion_*_4.png',
], { eager:true, import:'default' });
const pots = import.meta.glob<string>('../../../art/komachi-2099/stove/open/*.png', { eager:true, import:'default' });
for (const [path,url] of Object.entries(pots)) {
  const [state,angle] = path.split('/').pop()!.slice(0,-4).split('_');
  if (state === 'cold') register('stove_'+angle, url, specs['stove_'+angle].anchorGroundCenter);
}
// Extra Blender renders are centered at z = 0.45 and 2.45 respectively.
register('emptyMeal', emptyMeal, [56,76]);
register('meal', meal, [56,76]);
const arrival = import.meta.glob<string>('../../../art/komachi-visitors/*.webp', { eager:true, import:'default' });
for (const [path,url] of Object.entries(arrival)) {
  const key = path.split('/').pop()!.split('.')[0];
  register(key,url,guest.anchorGroundCenter);
  // Swapping the room axes mirrors the seated poses in this projection.
  if (/_(8|9|10|11|12)_(90|270)$/.test(key)) {
    const facing = key.endsWith('_90') ? '0' : '180';
    assets.set(key.slice(0,key.lastIndexOf('_')+1)+facing, assets.get(key)!);
  }
}
register('stool', stool, [96, 112 + .45 * heightUnit]);
const sheets = import.meta.glob<string>('../../../art/komachi-chef/crew/*_*.webp', { eager:true, import:'default' });
function prepareSheet(key: string) {
  if (!assets.has(key)) register(key, sheets['../../../art/komachi-chef/crew/'+key+'.webp'], ren.anchorGroundCenter);
}
for (const angle of [0,90,180,270]) {
  prepareSheet('shift_'+angle);
  prepareSheet('noodles_'+angle);
  prepareSheet('simmer_'+angle);
  prepareSheet('greens_'+angle);
  const anchor = specs['prep_'+angle].anchorGroundCenter;
  register('filled_'+angle,assemblyFrames['../../../art/komachi-service/prep/portion/portion_'+angle+'_4.png'],anchor);
}

// Fetch only the directions used by the installed stations.
export function prepareKitchen(items: Item[]) {
  for (const item of items) {
    if (item.kind === 'bar') prepareSheet('serve_'+item.angle);
    if (item.kind === 'komachi' || item.kind === 'prep' || item.kind === 'sink') {
      prepareSheet('work_'+facing(...specs[keyOf(item)].npcFacing));
    }
  }
}
// Only fetch the six frames of the installed orientation.
const doors = import.meta.glob<string>('../../../art/komachi-cold/door/*.png', { eager:true, import:'default' });
export function prepareDoor(item: Item) {
  for (let step = 1; step <= 6; step++) {
    const key = 'door_' + item.angle + '_' + step;
    if (!assets.has(key)) register(key, doors['../../../art/komachi-cold/door/' + key + '.png'], [256,496]);
  }
}
// These fixtures use the baked depth rather than separate appliance sprites.
const baked = (item: Item) => item.kind === 'cupboard' || item.kind === 'staffGate';
function furnitureKey(item: Item, door: number) {
  if (item.kind === 'komachi' && door) {
    const key = 'door_' + item.angle + '_' + door;
    if (assets.get(key)?.image.naturalWidth) return key;
  }
  return keyOf(item);
}

function actorSheets() {
  const names = [...assets.keys()].filter(k=>/^(shift|noodles|simmer|greens|work|serve)_/.test(k));
  for (const look of ['courier','mechanic']) for (const angle of [0,90,180,270]) names.push(look+'_'+angle);
  for (let step=0;step<=6;step++) names.push('door_'+step);
  return names;
}
export const ready = () => Promise.all([interiorReady, serviceReady, loadDepth(actorSheets()), ...Array.from(new Set(assets.values()), ({ image }) => image.decode())]);

const seated = surface(384,496).getContext('2d')!;

export function drawInterior(ctx: CanvasRenderingContext2D, room:Room) {
  ctx.drawImage(sceneFor(room).interior,0,0);
  komachiLight(ctx, room);
}

// Cache each guest separately so a moving figure can pass between seats.
// The bowl is part of the same layer, with its own depth at the table.
let seats = new WeakMap<Visit,{key:string,image:HTMLCanvasElement}>();
const dish = surface(144,144).getContext('2d')!;
export function seatedLayer(room:Room, guest:Visit) {
  const place = guest.seated;
  if (!place) return;
  const {x,y,bowl} = place;
  const [u,v] = project(room,x,y,place.lift);
  const {image,anchor} = assets.get(guest.portrait!)!;
  const left = Math.round(u-anchor[0]), top = Math.round(v-anchor[1]);
  const key = [left,top,guest.portrait,guest.state].join('/');
  let cached = seats.get(guest);
  if (cached?.key !== key) {
    const layer = cached?.image ?? surface(seated.canvas.width,seated.canvas.height);
    const pen = layer.getContext('2d')!;
    pen.clearRect(0,0,layer.width,layer.height);
    seated.clearRect(0,0,layer.width,layer.height);
    seated.save();
    if (place.rotated) { seated.translate(layer.width,0); seated.scale(-1,1); }
    seated.filter = guest.tint;
    seated.drawImage(image,0,0);
    seated.restore();
    const scene = sceneFor(room);
    scene.occlude(seated,x,y,left,top,'body',visitorDepth(guest.portrait!,place.lift,place.rotated));
    if (place.side>0) pen.drawImage(seated.canvas,0,0);
    if (guest.state !== 'waiting') {
      const [a,b] = project(room,bowl.x,bowl.y,bowl.z);
      const px = Math.round(a)-72, py = Math.round(b)-88;
      const meal = assets.get(guest.state==='finished' ? 'emptyMeal' : 'meal')!;
      dish.clearRect(0,0,144,144);
      dish.save();
      dish.shadowColor = '#040e1ccc';
      dish.shadowBlur = 7;
      dish.shadowOffsetY = 3;
      dish.drawImage(meal.image,72-meal.anchor[0],88-meal.anchor[1]);
      dish.restore();
      scene.occlude(dish,bowl.x,bowl.y,px,py,'meal');
      pen.drawImage(dish.canvas,px-left,py-top);
      if (guest.state==='eating' && place.side>0) {
        // Only the already depth-tested chopsticks may overlap the bowl.
        pen.save();
        pen.beginPath();
        pen.rect(px-left,py-top,144,Math.max(0,236-(py-top)));
        pen.clip();
        pen.drawImage(seated.canvas,0,0);
        pen.restore();
      }
    }
    if (place.side<0) pen.drawImage(seated.canvas,0,0);
    cached = {key,image:layer};
    seats.set(guest,cached);
  }
  return {image:cached.image,left,top,depth:x+y};
}

export function drawKitchen(ctx:CanvasRenderingContext2D, room:Room, items:Item[], door:number, bowlOnTable=false) {
  ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
  drawInterior(ctx,room);
  for (const item of items) {
    const key = item.kind==='komachi' && door ? furnitureKey(item,door)
      : item.kind==='prep' && bowlOnTable ? 'filled_'+item.angle : undefined;
    if (!key) continue;
    const {image,anchor} = assets.get(key)!;
    const [u,v] = project(room,...center(item));
    const layer = item.kind==='komachi' ? doorPanel(image,door) : image;
    ctx.drawImage(layer,Math.round(u-anchor[0]),Math.round(v-anchor[1]));
  }
}

function center(item: Item): [number,number] {
  const [w,h] = size(item);
  return [item.x+w/2,item.y+h/2];
}

function surface(w:number,h:number) {
  const layer = document.createElement('canvas');
  layer.width = w;
  layer.height = h;
  layer.hidden = true;
  layer.setAttribute('aria-hidden','true');
  return layer;
}
const cook = surface(...ren.spriteSize as [number,number]);
const walker = surface(...guest.spriteSize as [number,number]);
function overlaps(image:HTMLImageElement, x:number,y:number,layer:HTMLCanvasElement) {
  return x < layer.width && y < layer.height && x+image.naturalWidth>0 && y+image.naturalHeight>0;
}
function visitorKey(frame: NonNullable<Visit['frame']>) {
  return frame.sprite.replace('guest_', frame.look + '_');
}

type ActorFrame = Chef['frame'] | NonNullable<Visit['frame']>;
// Outside the threshold the guest is in front of the HTML portal.
export function positionOutside(element: HTMLImageElement, frame: NonNullable<Visit['frame']>, room: Room, transform: string) {
  const {image,anchor} = assets.get(visitorKey(frame))!;
  const [u,v] = project(room,frame.x,frame.y,frame.lift);
  if (element.src !== image.src) element.src = image.src;
  element.style.transform = transform + ' translate('+(u-anchor[0])+'px,'+(v-anchor[1])+'px)';
  element.style.opacity = String(frame.alpha);
}

export function drawActor(items: Item[], frame: ActorFrame, room: Room, target?: CanvasRenderingContext2D,
  foreground?: (frame: HTMLCanvasElement,x:number,y:number,alpha:number) => void) {
  const chef = 'door' in frame ? frame : undefined;
  const actor = chef ? cook : walker;
  const pen = actor.getContext('2d')!;
  let x = frame.x + (chef ? .5 : 0), y = frame.y + (chef ? .5 : 0);
  let key = 'look' in frame ? visitorKey(frame) : frame.sprite;
  let tile = 0;
  let bowl: [number,number] | undefined;
  if (chef) {
    const [dx,dy] = direction(chef.angle);
    key = 'shift_'+chef.angle;
    tile = ren.shift.indexOf(chef.pose);
    if (chef.noodle !== undefined) {
      key = 'noodles_'+chef.angle;
      tile = chef.noodle;
      // Leave the burner, then lean up to the scale until the bowl touches down.
      const reach = tile < 8 ? Math.min(1,(7-tile)/2) :
        Math.max(0,Math.min(1,(tile-15)/5,(23-tile)/3));
      x += dx*.17*reach;
      y += dy*.17*reach;
    } else if (chef.emptyBowl !== undefined) {
      key = 'simmer_'+chef.angle;
      tile = chef.emptyBowl;
    } else if (chef.vegetables !== undefined) {
      key = 'greens_'+chef.angle;
      tile = chef.vegetables;
    } else if (chef.work) {
      const {station,index} = chef.work;
      const sheet = (station === 'stove' ? 'simmer_' : 'work_') + chef.angle;
      key = sheet;
      tile = station === 'stove' ? index : (station === 'prep' ? 8 : 0) + index;
    }
    if (chef.work && chef.noodle === undefined) {
      const {station,index} = chef.work;
      if (station === 'komachi') {
        const t = chef.door / 6;
        // Step away from the hinge before the door swings past the shoulder.
        const side = .34*Math.min(1,t*1.5);
        const back = .32*Math.sin(Math.PI*t*.8);
        x += dy*side - dx*back;
        y -= dx*side + dy*back;
      } else if (station==='prep' && chef.work.greens !== undefined) {
        // The knife is in the right hand, 22 cm from the body centre.
        const cut = Math.max(0,chef.work.greens-1);
        const lean = chef.vegetables !== undefined ? (index-27)/4 : 1;
        const across = chef.vegetables !== undefined ? -.3*lean : -.44 + .075*cut;
        x += (dx*.15 + dy*across)*lean;
        y += (dy*.15 - dx*across)*lean;
      } else {
        const reach = index >= 28 ? (index-27)/4 : Math.min(1,index/4);
        x += dx*.17*reach;
        y += dy*.17*reach;
      }
    }
    if (chef.atCounter) {
      // Match the nine-centimetre step toward the hot pad in room_v7.py.
      x += dx * ren.counterOffset;
      y += dy * ren.counterOffset;
      const sheet = 'serve_'+chef.angle;
      if (chef.serveFrame) {
        key = sheet;
        // The first seven frames, contact hold and last three frames share poses.
        const f = chef.serveFrame-1;
        tile = Math.max(0, Math.min(26,f-6)) + Math.min(22,Math.max(0,f-36));
        if (chef.serveFrame >= ren.serve.contactFrame) {
          bowl = project(room,x+dx*ren.bowlReach,y+dy*ren.bowlReach,ren.counterHeight);
        }
      }
    }
  }
  const {image,anchor} = assets.get(key)!;
  const [u,v] = project(room,x,y);
  const left = Math.round(u-anchor[0]), top = Math.round(v-anchor[1]);
  pen.clearRect(0,0,actor.width,actor.height);
  pen.save();
  pen.translate(anchor[0],anchor[1]);
  pen.scale(1,.46);
  const shadow = pen.createRadialGradient(0,0,18,0,0,83);
  shadow.addColorStop(0,'#21171177');
  shadow.addColorStop(1,'#21171100');
  pen.fillStyle = shadow;
  pen.fillRect(-83,-83,166,166);
  pen.restore();
  // Chef frames include utensils and the bowl through release.
  if (chef) {
    const [w,h] = ren.spriteSize;
    const sw = image.naturalWidth/ren.columns, sh = h*sw/w;
    pen.drawImage(image, tile%ren.columns*sw, Math.floor(tile/ren.columns)*sh, sw,sh, 0,0,w,h);
  } else {
    pen.save();
    if ('tint' in frame) pen.filter = frame.tint;
    if ('rotated' in frame && frame.rotated) {
      pen.translate(actor.width,0);
      pen.scale(-1,1);
    }
    pen.drawImage(image,0,'lift' in frame ? -Math.round(frame.lift*heightUnit) : 0);
    pen.restore();
  }
  const pose = 'lift' in frame ? visitorDepth(key,frame.lift,frame.rotated) : poseDepth(key,tile);
  // Walking sprites slide upward inside a floor-anchored shadow layer.
  pose.shift = Math.round(pose.lift*heightUnit);
  if (chef?.door) {
    const fridge = items.find(item=>item.kind==='komachi')!;
    const [a,b] = project(room,...center(fridge));
    const {anchor} = assets.get(furnitureKey(fridge,chef.door))!;
    pose.door = movingDoor(chef.door,Math.round(a-anchor[0]),Math.round(b-anchor[1]));
  }
  sceneFor(room).occlude(pen,x,y,left,top,'body',pose);
  if (bowl && chef) {
    pen.save();
    pen.translate(-left,-top);
    pen.globalCompositeOperation = 'destination-over';
    pen.fillStyle = '#21100566';
    pen.beginPath();
    pen.ellipse(...bowl,26,12,0,0,Math.PI*2);
    pen.fill();
    if (chef.angle < 180) pen.globalCompositeOperation = 'source-over';
    drawSteam(pen,bowl,chef.serving);
    pen.restore();
  }
  if ('alpha' in frame) walker.style.opacity = String(frame.alpha);
  if (target) {
    target.save();
    if ("alpha" in frame) target.globalAlpha *= frame.alpha;
    target.drawImage(actor,left,top);
    foreground?.(actor,left,top,target.globalAlpha);
    target.restore();
  }

}

// A small transparent layer keeps the moving spray separate from the cached room.
const spray = surface(96,112);
const water = spray.getContext('2d')!;

export function drawWater(items: Item[], sink: number, progress: number, room: Room) {
  const flow = Math.min(1, (progress - .07) / .08, (.93 - progress) / .08);
  if (flow <= 0) return;
  const outlet = sinkOutlet(items[sink]);
  const [u,v] = project(room, outlet.x, outlet.y, outlet.z);
  const left = Math.round(u) - 48, top = Math.round(v) - 8;
  // Stop just inside the basin, above the occluding front rim.
  const drop = (outlet.z - .99) * heightUnit;
  water.clearRect(0, 0, spray.width, spray.height);
  water.save();
  water.translate(48, 8);
  water.globalAlpha = flow;
  water.lineCap = 'round';
  for (let i = -3; i <= 3; i++) {
    const x = i * 4;
    const t = (progress * 11 + i * .37 + 2) % 1;
    const y = drop * t * t;
    water.strokeStyle = '#96e4f68c';
    water.lineWidth = 4;
    water.beginPath();
    water.moveTo(x, 0);
    water.lineTo(x * .74, drop);
    water.stroke();
    water.strokeStyle = '#efffff';
    water.lineWidth = 2;
    water.beginPath();
    water.moveTo(x * (1 - .26 * t * t), y);
    water.lineTo(x * (1 - .26 * t * t), Math.min(drop, y + 6 + t * 10));
    water.stroke();
  }
  water.fillStyle = '#c1f3ffd9';
  water.beginPath();
  water.ellipse(0, drop, 18, 5, 0, 0, 2 * Math.PI);
  water.fill();
  for (let i = 0; i < 14; i++) {
    const t = (progress * 8 + i * .618) % 1;
    const x = (i % 2 ? 1 : -1) * (5 + t * (14 + i));
    const y = drop - (14 + (i % 5) * 5) * 4 * t * (1 - t);
    water.globalAlpha = flow * (1 - t);
    water.beginPath();
    water.arc(x, y, 2 + i % 2, 0, 2 * Math.PI);
    water.fill();
  }
  water.restore();

  return compositeEffect(water, items, sink, room, left, top);
}

// Apply the same depth order as the cached furniture to kitchen effects.
function compositeEffect(layer: CanvasRenderingContext2D,
  items: Item[], station: number, room: Room, left: number, top: number) {
  const sorted = order(items);
  layer.save();
  layer.globalCompositeOperation = 'destination-out';
  for (const i of sorted.slice(sorted.indexOf(station) + 1)) {
    if (baked(items[i])) continue;
    const [a,b] = project(room, ...center(items[i]));
    const part = assets.get(keyOf(items[i]))!;
    const x = Math.round(a-part.anchor[0])-left, y = Math.round(b-part.anchor[1])-top;
    if (overlaps(part.image,x,y,layer.canvas)) layer.drawImage(part.image,x,y);
  }
  layer.restore();
  return {image:layer.canvas,left,top};
}

const potLayer = surface(256,352);
const potPen = potLayer.getContext('2d')!;

export function drawStove(items: Item[], stove: number, progress: number, room: Room) {
  const item = items[stove];
  const { heat, steam, turn } = stoveState(progress);
  const [pot] = kitchenAnchors(item);
  const [u,v] = project(room, pot.x, pot.y, pot.z);
  const left = Math.round(u) - 128, top = Math.round(v) - 222;
  const pen = potPen;
  pen.clearRect(0, 0, potLayer.width, potLayer.height);
  pen.save();
  pen.translate(u-left,v-top-2);
  // Light only the ring beneath the pot. Painting the full old cooker here
  // replaced neighbouring dishes and the sides of the baked worktop.
  pen.save();
  pen.globalAlpha = heat;
  pen.strokeStyle = '#ffb338';
  pen.lineWidth = 3;
  pen.shadowColor = '#ff5200';
  pen.shadowBlur = 12;
  pen.beginPath();
  pen.ellipse(0,(pot.z-1.22)*heightUnit,68,34,0,0,Math.PI);
  pen.stroke();
  pen.restore();
  // Project the surface as an ellipse. The noodles follow the chopsticks
  // with a slight lag, while small bubbles break around the edge.
  pen.save();
  pen.scale(1,.5);
  pen.beginPath();
  pen.arc(0,0,54,0,Math.PI*2);
  pen.clip();
  pen.globalAlpha = heat * Math.max(0, Math.min(1, (24-progress*32)/4));
  pen.lineCap = 'round';
  for (let j=0;j<13;j++) {
    pen.beginPath();
    for (let k=0;k<=36;k++) {
      const t = k/36;
      const a = j*2.4 + t*(3.5+Math.sin(j*7)) - turn*Math.PI*1.6;
      const r = 10+j*2.7 + 7*Math.sin(t*13+j*3+turn*5) + 3*Math.cos(t*33+j);
      pen.lineTo(r*Math.cos(a),r*Math.sin(a));
    }
    pen.lineWidth = 4;
    pen.strokeStyle = '#713015';
    pen.stroke();
    pen.lineWidth = 3;
    pen.strokeStyle = j%3 ? '#efb855' : '#ffe59a';
    pen.stroke();
  }
  for (let i=0;i<34;i++) {
    const age = (progress*9+i*.37)%1;
    const r = 24+24*Math.sin(i*7)**2;
    pen.globalAlpha = steam*(1-age);
    pen.strokeStyle = '#fff5bf';
    pen.lineWidth = 1.8;
    pen.beginPath();
    pen.arc(r*Math.cos(i*2.4),r*Math.sin(i*2.4),1+age*6,0,Math.PI*2);
    pen.stroke();
  }
  pen.restore();

  for (let i = 0; i < 24 && steam > 0; i++) {
    const age = (progress * 3.6 + i / 24) % 1;
    const drift = Math.sin(i * 2.4 + age * 4) * 13 + Math.sin(age * 8 + progress * 18) * 17;
    const radius = 7 + 34 * age;
    const cx = Math.sin(i*13)*36 + age * drift, cy = -age * 123;
    pen.globalAlpha = steam * .42 * (1 - age);
    const cloud = pen.createRadialGradient(cx, cy, 0, cx, cy, radius);
    cloud.addColorStop(0, '#fffdf1');
    cloud.addColorStop(1, 'rgba(230,245,255,0)');
    pen.fillStyle = cloud;
    pen.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  }
  pen.restore();
  return compositeEffect(pen, items, stove, room, left, top);
}

// Transparent Blender passes share the prep table's ground anchor and bowl occlusion.
export function prepareAssembly(item: Item) {
  for (const step of [1,2,3,4,6,7]) {
    const key = 'assembly_' + item.angle + '_' + step;
    if (!assets.has(key)) {
      register(key,assemblyFrames['../../../art/komachi-service/prep/assembly/'+key+'.png'],specs[keyOf(item)].anchorGroundCenter);
    }
  }
}

const foodLayer = surface(1,1);
const food = foodLayer.getContext('2d')!;
export function drawAssembly(items: Item[], prep: number, step: number, room: Room) {
  const item = items[prep];
  const frame = assets.get('assembly_' + item.angle + '_' + step);
  if (!frame?.image.naturalWidth) return;
  const {image, anchor} = frame;
  const [u,v] = project(room, ...center(item));
  if (foodLayer.width !== image.width || foodLayer.height !== image.height) {
    foodLayer.width = image.width;
    foodLayer.height = image.height;
  }
  food.clearRect(0, 0, image.width, image.height);
  food.drawImage(image, 0, 0);
  return compositeEffect(food, items, prep, room, Math.round(u - anchor[0]), Math.round(v - anchor[1]));
}

function drawSteam(ctx: CanvasRenderingContext2D, point: [number,number], seconds: number) {
  ctx.save();
  ctx.translate(...point);
  for (let i=0; i<14; i++) {
    const age = (seconds*1.35 + i/14)%1;
    const sx = Math.sin(i*2.4 + age*5)*9, sy = -28-age*61;
    const r = 5+age*15;
    const mist = ctx.createRadialGradient(sx,sy,0,sx,sy,r);
    mist.addColorStop(0,'#fff9eb');
    mist.addColorStop(1,'rgba(255,255,255,0)');
    ctx.globalAlpha = .45*(1-age);
    ctx.fillStyle = mist;
    ctx.fillRect(sx-r,sy-r,r*2,r*2);
  }
  ctx.restore();
}

// Keep only URLs and gameplay state while the public lift is away.
export function suspendKomachi() {
  releaseActorDepth();
  seats = new WeakMap();
  const sources=new Map<HTMLImageElement,string>();
  for (const {image} of new Set(assets.values())) {
    sources.set(image,image.src);
    image.removeAttribute('src');
  }
  return async () => {
    for(const [image,url] of sources) image.src=url;
    await ready();
  };
}
