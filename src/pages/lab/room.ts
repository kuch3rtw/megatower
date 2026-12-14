import { direction, facing } from './path';
import { heightUnit, project } from './camera';
import { worktopBehind, kitchenAnchors, sinkOutlet, stoveState } from './kitchen';
import { type Room, cells, conflict, keyOf, order, points, size, specs, type Item } from './layout';
import manifest from '../../../art/komachi-room/manifest.json';
import lantern from './lantern.png';
import stool from './stool.png';
import type { Visit, GuestPlace } from './guest';
import eatingBack from '../../../art/ren-guest/eat_270.png';
import seatedBack from '../../../art/ren-guest/sit_270.png';
import eatingGuest from '../../../art/ren-guest/eat_90.png';
import eatPose from '../../../art/ren-guest/eat_90.json';
import emptyMeal from '../../../art/komachi-chef/empty-meal.png';
import meal from '../../../art/komachi-chef/meal.png';
import ren from './ren-v7/ren.json';
import guest from '../../../art/ren-guest/sit_90.json';
import seatedGuest from '../../../art/ren-guest/sit_90.png';
import type { Chef } from './chef';

const tiles = import.meta.glob<string>([
  '../../../art/komachi-room/floor/*[0-3].png',
  '../../../art/komachi-room/wall/{tile,menu,extract}_0.png',
  '../../../art/komachi-room/wall/{tile,menu,slats,window}_90.png',
  '../../../art/komachi-room/trim/{corner,end,edge_x,edge_y,threshold_x,threshold_y}.png',
  '../../../art/komachi-night/{chair,table}/*_[0-9]*.png',
  '../../../art/komachi-cold/komachi_[0-9]*.png',
  '../../../art/komachi-line/vending/vending_[0-9]*.png',
  '../../../art/komachi-2099/sink/sink_[0-9]*.png',
  '../../../art/komachi-service/bar/bar_[0-9]*.png',
  '../../../art/komachi-service/till/till_[0-9]*.png',
  '../../../art/komachi-service/prep/prep_[0-9]*.png',
], { eager: true, import: 'default' });

const assets = new Map<string, { image: HTMLImageElement; anchor: number[] }>();
function register(key: string, url: string, anchor: number[]) {
  const image = new Image();
  image.src = url;
  assets.set(key, { image, anchor });
}
for (const [path, url] of Object.entries(tiles)) {
  const key = path.split('/komachi-room/')[1]?.slice(0, -4);
  if (key) register(key, url, manifest.items[key as keyof typeof manifest.items].anchor);
  else register(path.split('/').pop()!.slice(0, -4), url, specs[path.split('/').pop()!.slice(0,-4)].anchorGroundCenter);
}
const assemblyFrames = import.meta.glob<string>([
  '../../../art/komachi-service/prep/assembly/*.png',
  '../../../art/komachi-service/prep/portion/portion_*_4.png',
], { eager:true, import:'default' });
const emptyTables = import.meta.glob<string>('../../../art/komachi-service/prep/empty/*.png', { eager:true, import:'default' });
const pots = import.meta.glob<string>('../../../art/komachi-2099/stove/open/*.png', { eager:true, import:'default' });
for (const [path,url] of Object.entries(pots)) {
  const [state,angle] = path.split('/').pop()!.slice(0,-4).split('_');
  if (state === 'cold') register('stove_'+angle, url, specs['stove_'+angle].anchorGroundCenter);
}
// Extra Blender renders are centered at z = 0.45 and 2.45 respectively.
register('eating', eatingGuest, eatPose.anchorGroundCenter);
register('emptyMeal', emptyMeal, [56,76]);
register('meal', meal, [56,76]);
register('eating270', eatingBack, eatPose.anchorGroundCenter);
register('guest270', seatedBack, guest.anchorGroundCenter);
const arrival = import.meta.glob<string>('../../../art/ren-guest/arrival/*.webp', { eager:true, import:'default' });
for (const [path,url] of Object.entries(arrival)) {
  register(path.split('/').pop()!.split('.')[0],url,guest.anchorGroundCenter);
}
register('guest', seatedGuest, guest.anchorGroundCenter);
register('stool', stool, [96, 112 + .45 * heightUnit]);
register('lantern', lantern, [96, 112 + 2.45 * heightUnit]);
const sheets = import.meta.glob<string>('./ren-v7/*_*.webp', { eager:true, import:'default' });
function prepareSheet(key: string) {
  if (!assets.has(key)) register(key, sheets['./ren-v7/'+key+'.webp'], ren.anchorGroundCenter);
}
for (const angle of [0,90,180,270]) {
  prepareSheet('shift_'+angle);
  prepareSheet('noodles_'+angle);
  prepareSheet('simmer_'+angle);
  prepareSheet('greens_'+angle);
  const anchor = specs['prep_'+angle].anchorGroundCenter;
  register('empty_'+angle,emptyTables['../../../art/komachi-service/prep/empty/empty_'+angle+'.png'],anchor);
  register('filled_'+angle,assemblyFrames['../../../art/komachi-service/prep/portion/portion_'+angle+'_4.png'],anchor);
}

// Fetch only the directions used by the installed stations.
export function prepareKitchen(items: Item[]) {
  for (const item of items) {
    if (item.kind === 'bar') prepareSheet('serve_'+item.angle);
    if (item.kind === 'stove') {
      const key = 'boil_'+item.angle;
      const spec = specs[keyOf(item)];
      if (!assets.has(key)) {
        register(key,pots['../../../art/komachi-2099/stove/open/hot_'+item.angle+'.png'],spec.anchorGroundCenter);
      }
    } else if (item.kind === 'komachi' || item.kind === 'prep') {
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
function furnitureKey(item: Item, door: number, bowlOnTable = false) {
  if (item.kind === 'prep' && !bowlOnTable) return 'empty_'+item.angle;
  if (item.kind === 'komachi' && door) {
    const key = 'door_' + item.angle + '_' + door;
    if (assets.get(key)?.image.naturalWidth) return key;
  }
  return keyOf(item);
}

export const ready = Promise.all([...assets.values()].map(({ image }) => image.decode()));

const [width, height] = manifest.tilePx;
// The curved backrest of chair_270 sits between the camera and the diner.
function drawBackrest(ctx: CanvasRenderingContext2D, room: Room, x: number, y: number) {
  const {image,anchor} = assets.get('chair_270')!;
  const [u,v] = project(room,x,y);
  ctx.save();
  ctx.translate(Math.round(u-anchor[0]),Math.round(v-anchor[1]));
  ctx.shadowColor = 'transparent';
  ctx.beginPath();
  ctx.moveTo(121,115);
  ctx.bezierCurveTo(174,115,214,97,214,68);
  ctx.lineTo(241,58);
  ctx.lineTo(254,138);
  ctx.lineTo(147,196);
  ctx.lineTo(121,181);
  ctx.clip();
  ctx.drawImage(image,0,0);
  ctx.restore();
}

export function draw(ctx: CanvasRenderingContext2D, layers: { walls: boolean; furniture: boolean; grid: boolean }, items: Item[], selected: number, room: Room, door = 0, diners: Visit[] = [], bowlOnTable = false) {
  const {columns,rows} = room;
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  function sprite(key: string, x: number, y: number) {
    const { image, anchor } = assets.get(key)!;
    const [u, v] = project(room,x, y);
    ctx.drawImage(image, Math.round(u - anchor[0]), Math.round(v - anchor[1]));
  }
  function line(x: number, y: number, x2: number, y2: number) {
    ctx.beginPath();
    ctx.moveTo(...project(room,x, y));
    ctx.lineTo(...project(room,x2, y2));
    ctx.stroke();
  }
  // Composite at native 4× before scaling the entire canvas to avoid tile seams.
  ctx.fillStyle = '#24262a';
  ctx.beginPath();
  for (const [x, y] of [[0,0],[columns,0],[columns,rows],[0,rows]]) {
    const [u, v] = project(room,x,y);
    ctx.lineTo(u,v+25);
  }
  ctx.fill();
  for (let x = 0; x < columns; x++) {
    for (let y = 0; y < rows; y++) {
      const variant = (3*x + y*y + x*y) % 4;
      sprite('floor/' + (x < 7 && y < 3 ? 'kitchen' : 'hall') + variant, x+.5, y+.5);
    }
  }
  for (let x = .5; x < columns; x++) {
    if (x < 7) sprite('trim/threshold_x', x, 3);
    sprite('trim/edge_x', x, rows);
  }
  for (let y = .5; y < rows; y++) sprite('trim/edge_y', columns, y);
  if (columns > 7) for (let y = .5; y < 3; y++) sprite('trim/threshold_y', 7, y);
  if (layers.grid) {
    ctx.strokeStyle = '#32ffeb';
    ctx.lineWidth = 3;
    for (let x = 0; x <= columns; x++) line(x,0,x,rows);
    for (let y = 0; y <= rows; y++) line(0,y,columns,y);
  }
  if (layers.walls) {
    sprite('trim/corner', -.08, -.08);
    ['tile','extract','extract','tile','tile','menu','tile','tile','menu','tile','menu','tile'].slice(0,columns).forEach((kind, i) =>
      sprite('wall/' + kind + '_0', i+.5, 0));
    ['tile','menu','slats','window','window','slats','menu','slats','window','window','slats','menu'].slice(0,rows).forEach((kind, i) =>
      sprite('wall/' + kind + '_90', 0, i+.5));
    sprite('trim/end', -.08, rows);
    sprite('trim/end', columns, -.08);
    for (const y of [2.5, 5.5, 7.5, 10.5]) {
      if (y >= rows) break;
      const [u,v] = project(room,.292,y);
      const glow = ctx.createRadialGradient(u,v-350,0,u,v-350,154);
      glow.addColorStop(0,'#ff762284');
      glow.addColorStop(1,'#ff762200');
      ctx.fillStyle = glow;
      ctx.fillRect(u-154,v-504,308,308);
      sprite('lantern', .292, y);
    }
  }
  if (!layers.furniture) return;
  const active = items[selected];
  const invalid = active && conflict(items,selected,active,room);
  const color = invalid ? '#ff5364' : '#50ffcf';
  ctx.save();
  ctx.shadowColor = '#20120785';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 10;
  for (const i of order(items)) {
    if (i === selected) continue;
    const item = items[i];
    const [x,y] = center(item);
    const visitor = diners.find(v => v.seated?.seat === item);
    const place = visitor?.seated;
    if (place) {
      sprite(keyOf(item), place.x, place.y);
      sprite((visitor?.state === 'eating' ? 'eating' : 'guest') + (item.angle === 270 ? '270' : ''), place.x, place.y);
      if (item.angle === 270) drawBackrest(ctx,room,place.x,place.y);
    } else {
      sprite(furnitureKey(item, door, bowlOnTable), x, y);
      if (item.kind === 'prep' && bowlOnTable) {
        ctx.save();
        ctx.shadowColor = 'transparent';
        sprite('filled_'+item.angle,x,y);
        ctx.restore();
      }
    }
    for (const guest of diners) {
      const place = guest.seated;
      const dining = guest.state;
      if (!place || item !== place.table || dining === 'waiting') continue;
      const {x,y,z} = place.bowl;
      const [u,v] = project(room,x,y,z);
      ctx.save();
      ctx.shadowBlur = 7;
      ctx.shadowOffsetY = 3;
      const bowl = assets.get(dining === 'finished' ? 'emptyMeal' : 'meal')!;
      ctx.drawImage(bowl.image, Math.round(u-bowl.anchor[0]), Math.round(v-bowl.anchor[1]));
      ctx.restore();
      if (dining === 'eating' && place.seat.angle === 90) {
        // The forearms, chopsticks and lifted noodles extend over the table edge.
        const [a,b] = project(room,place.x,place.y);
        const { image, anchor } = assets.get('eating')!;
        const upper = 236;
        ctx.save();
        ctx.shadowColor = 'transparent';
        ctx.drawImage(image, 0,0,image.width,upper,
          Math.round(a-anchor[0]),Math.round(b-anchor[1]),image.width,upper);
        ctx.restore();
      }
    }
  }
  ctx.restore();
  function drawAnchors(item: Item) {
    for (const {x, y, z} of kitchenAnchors(item)) {
      const [u, v] = project(room, x, y, z);
      ctx.beginPath();
      ctx.arc(u, v, 15, 0, Math.PI * 2);
      ctx.fillStyle = '#172535';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#ffcb68';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(u, v, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#ffcb68';
      ctx.fill();
    }
  }
  if (!active) {
    if (layers.grid) items.forEach(drawAnchors);
    return;
  }

  // Keep the draft visible even behind taller objects while editing.
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  ctx.globalAlpha = invalid ? .58 : .91;
  sprite(keyOf(active), ...center(active));
  ctx.restore();
  function mark(x: number, y: number, tint: string) {
    ctx.beginPath();
    ctx.moveTo(...project(room,x,y));
    ctx.lineTo(...project(room,x+1,y));
    ctx.lineTo(...project(room,x+1,y+1));
    ctx.lineTo(...project(room,x,y+1));
    ctx.closePath();
    ctx.fillStyle = tint + '40';
    ctx.fill();
    ctx.strokeStyle = tint;
    ctx.lineWidth = 6;
    ctx.stroke();
  }
  for (const [x,y] of cells(active)) mark(x,y,color);
  for (const p of points(items,selected,active,room)) {
    const tint = p.blocked ? '#ff5364' : p.guest ? '#ffbf63' : '#69d6ff';
    mark(p.x,p.y,tint);
    const [u,v] = project(room,p.x+.5,p.y+.5);
    ctx.beginPath();
    ctx.arc(u,v,31,0,Math.PI*2);
    ctx.fillStyle = '#131d28';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = tint;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 36px system-ui';
    ctx.fillText(p.blocked ? '×' : p.guest ? 'Г' : 'Р',u,v);
  }
  if (layers.grid) drawAnchors(active);
}

function center(item: Item): [number,number] {
  const [w,h] = size(item);
  return [item.x+w/2,item.y+h/2+(item.kind === 'stool' ? .16 : 0)];
}
export function delta(u: number, v: number) {
  return { x: Math.round(u/width + v/height), y: Math.round(v/height - u/width) };
}

const sample = document.createElement('canvas');
sample.width = sample.height = 1;
const pixel = sample.getContext('2d',{willReadFrequently:true})!;
export function hitsGuest(place: GuestPlace, room: Room, u: number, v: number) {
  const {image,anchor} = assets.get(place.seat.angle === 270 ? 'guest270' : 'guest')!;
  const [a,b] = project(room,place.x,place.y);
  const x = Math.floor(u-a+anchor[0]), y = Math.floor(v-b+anchor[1]);
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) return false;
  pixel.clearRect(0,0,1,1);
  pixel.drawImage(image,x,y,1,1,0,0,1,1);
  return pixel.getImageData(0,0,1,1).data[3] > 32;
}

export function pick(items: Item[], selected: number, u: number, v: number, room: Room) {
  const indices = order(items).reverse().filter(i => i !== selected);
  if (selected >= 0) indices.unshift(selected);
  for (const i of indices) {
    const item = items[i];
    const { image, anchor } = assets.get(keyOf(item))!;
    const [a,b] = project(room,...center(item));
    const x = Math.floor(u) - Math.round(a-anchor[0]);
    const y = Math.floor(v) - Math.round(b-anchor[1]);
    if (x<0 || y<0 || x>=image.width || y>=image.height) continue;
    pixel.clearRect(0,0,1,1);
    pixel.drawImage(image,x,y,1,1,0,0,1,1);
    if (pixel.getImageData(0,0,1,1).data[3] > 32) return i;
  }
  return -1;
}

// Mask just the moving sprite against furniture in front of Ren's feet.
// The room underneath stays cached while the chef walks.
const actor = document.createElement('canvas');
actor.width = Math.max(ren.spriteSize[0], guest.spriteSize[0]);
actor.height = Math.max(ren.spriteSize[1], guest.spriteSize[1]);
const pen = actor.getContext('2d')!;
// Right palm in the four V7 prep views, measured from the sprite origin.
// The handle passes behind the fingers. The blade follows the table depth.
function drawPrepKnife(angle: number, index: number) {
  const down = index === 3 || index === 6;
  const [x,y] = [[70,205],[222,230],[283,149],[93,142]][angle/90];
  pen.save();
  pen.translate(x, y + (down ? 18 : 0));
  const [dx,dy] = direction(angle);
  pen.transform(dx-dy, (dx+dy)*.5, 0, 1, 0, 0);
  pen.fillStyle = '#432921';
  pen.fillRect(-21,-4,36,9);
  pen.fillStyle = '#d7b175';
  pen.fillRect(-18,-3,3,7);
  pen.fillRect(10,-4,5,9);
  const steel = pen.createLinearGradient(0,-6,0,16);
  steel.addColorStop(0,'#f8f6df');
  steel.addColorStop(.25,'#82909c');
  steel.addColorStop(.8,'#d7e4ea');
  steel.addColorStop(1,'#ffffff');
  pen.fillStyle = steel;
  pen.strokeStyle = '#39404b';
  pen.lineWidth = 1.5;
  pen.beginPath();
  pen.moveTo(15,-6);
  pen.lineTo(59,-6);
  pen.quadraticCurveTo(55,15,39,16);
  pen.lineTo(15,16);
  pen.closePath();
  pen.fill();
  pen.stroke();
  pen.restore();
}

type ActorFrame = Chef['frame'] | NonNullable<Visit['frame']>;
// Outside the threshold the guest is in front of the HTML portal.
export function positionOutside(element: HTMLImageElement, frame: NonNullable<Visit['frame']>, room: Room, transform: string) {
  const {image,anchor} = assets.get(frame.sprite)!;
  const [u,v] = project(room,frame.x,frame.y);
  if (element.src !== image.src) element.src = image.src;
  element.style.transform = transform + ' translate('+(u-anchor[0])+'px,'+(v-anchor[1])+'px)';
  element.style.opacity = String(frame.alpha);
}

export function drawActor(ctx: CanvasRenderingContext2D, items: Item[], frame: ActorFrame, room: Room) {
  const chef = 'door' in frame ? frame : undefined;
  let x = frame.x + (chef ? .5 : 0), y = frame.y + (chef ? .5 : 0);
  let key = frame.sprite;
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
      if (assets.get(sheet)?.image.naturalWidth) {
        key = sheet;
        tile = station === 'stove' ? index : ren.work.indexOf(station)*ren.posesPerStation + index;
      } else {
        tile = ren.shift.indexOf('idle');
      }
    }
    if (chef.work && chef.noodle === undefined) {
      const {station,index} = chef.work;
      if (station === 'komachi') {
        const t = chef.door / 6;
        x -= (dy*.29 + dx*.19)*t;
        y += (dx*.29 - dy*.19)*t;
      } else if (chef.work.greens !== undefined && chef.vegetables === undefined) {
        const cut = Math.max(0,chef.work.greens-1);
        const across = .035 + .065*cut;
        const depth = [.02,.06,.02,-.04][chef.angle/90];
        const lean = Math.min(1,index/3);
        x += (dx*depth + dy*across)*lean;
        y += (dy*depth + dx*(.30-across))*lean;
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
      if (chef.serveFrame && assets.get(sheet)?.image.naturalWidth) {
        key = sheet;
        tile = chef.serveFrame-1;
        if (chef.serveFrame >= ren.serve.contactFrame) {
          bowl = project(room,x+dx*ren.bowlReach,y+dy*ren.bowlReach,ren.counterHeight);
        }
      } else if (chef.serveFrame) {
        tile = ren.shift.indexOf('carry0');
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
  // The bowl is part of the V7 render, including after hand release.
  if (chef) {
    const [w,h] = ren.spriteSize;
    if (chef.work?.greens && chef.work.index >= 3 && key.startsWith('work_')) {
      drawPrepKnife(chef.angle,chef.work.index);
    }
    pen.drawImage(image, tile%ren.columns*w, Math.floor(tile/ren.columns)*h, w,h, 0,0,w,h);
  } else {
    pen.drawImage(image,0,0);
  }
  pen.save();
  pen.globalCompositeOperation = 'destination-out';
  for (const item of items) {
    const [a,b] = center(item);
    if (a+b <= x+y) continue;
    if (chef && worktopBehind(item,x,y)) continue;
    const [i,j] = project(room,a,b);
    const part = assets.get(furnitureKey(item, chef?.door ?? 0, chef?.bowlOnTable))!;
    pen.save();
    const station = chef?.work?.station === 'setdown' ? 'prep' : chef?.work?.station;
    if (chef && station === item.kind && chef.angle < 180 && item.kind !== 'komachi') {
      // Only the apron and legs behind the near worktop edge are occluded.
      pen.beginPath();
      if (item.kind === 'stove' || chef.work?.station === 'setdown') {
        // Keep the chopsticks above the broth and hide the apron behind the counter.
        const stove = item.kind === 'stove';
        const pot = kitchenAnchors(item)[stove ? 0 : 1];
        const radius = stove ? 56 : 40;
        const [px,py] = project(room,pot.x,pot.y,stove ? pot.z : 1.411);
        const cx = px-left, cy = py-top;
        // The narrow opening keeps the apron behind the bowl on side views.
        const edge = stove ? cy : cy-24;
        pen.moveTo(0,edge);
        pen.lineTo(cx-radius,edge);
        pen.lineTo(cx-radius,cy);
        pen.ellipse(cx,cy,radius,radius/2,0,Math.PI,0,true);
        pen.lineTo(cx+radius,edge);
        pen.lineTo(actor.width,edge);
        pen.lineTo(actor.width,actor.height);
        pen.lineTo(0,actor.height);
      } else {
        pen.rect(0,anchor[1]-113,actor.width,actor.height);
      }
      pen.clip();
    }
    // At the counter the bowl and hands reach over the near edge.
    if (chef?.serveFrame && chef.angle < 180 && item.kind === 'bar') {
      // Preserve the reaching arm without cutting the apron along a horizontal line.
      const side = chef.angle === 0 ? -1 : 1;
      // Follow the reach, then leave only the bowl over the counter.
      const reach = Math.min(1, Math.max(0,(chef.serveFrame-15)/16));
      const release = Math.min(1, Math.max(0,(chef.serveFrame-45)/9));
      const cx = anchor[0]+side*98, cy = anchor[1]-198+39*release;
      const rx = 82-49*release, ry = 39+34*reach-47*release;
      pen.beginPath();
      pen.rect(0,0,actor.width,actor.height);
      pen.moveTo(cx+rx,cy);
      pen.ellipse(cx,cy,rx,ry,0,0,Math.PI*2);
      pen.clip('evenodd');
    }
    pen.drawImage(part.image,Math.round(i-part.anchor[0])-left,Math.round(j-part.anchor[1])-top);
    pen.restore();
  }
  pen.restore();
  ctx.save();
  if (bowl && chef) {
    ctx.fillStyle = '#21100566';
    ctx.beginPath();
    ctx.ellipse(...bowl,26,12,0,0,Math.PI*2);
    ctx.fill();
    if (chef.angle >= 180) drawSteam(ctx,bowl,chef.serving);
  }
  if ('alpha' in frame) ctx.globalAlpha = frame.alpha;
  ctx.drawImage(actor,left,top);
  if (bowl && chef && chef.angle < 180) drawSteam(ctx,bowl,chef.serving);
  ctx.restore();
  if ('backrest' in frame && frame.backrest) drawBackrest(ctx,room,x,y);
  return [left,top,actor.width,actor.height] as const;
}

// A small transparent layer keeps the moving spray separate from the cached room.
const spray = document.createElement('canvas');
spray.width = 96;
spray.height = 112;
const water = spray.getContext('2d')!;

export function drawWater(ctx: CanvasRenderingContext2D, items: Item[], sink: number, progress: number, room: Room) {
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

  return compositeEffect(ctx, water, items, sink, room, left, top);
}

// Apply the same depth order as the cached furniture to kitchen effects.
function compositeEffect(ctx: CanvasRenderingContext2D, layer: CanvasRenderingContext2D,
  items: Item[], station: number, room: Room, left: number, top: number) {
  const sorted = order(items);
  layer.save();
  layer.globalCompositeOperation = 'destination-out';
  for (const i of sorted.slice(sorted.indexOf(station) + 1)) {
    const [a,b] = project(room, ...center(items[i]));
    const part = assets.get(keyOf(items[i]))!;
    layer.drawImage(part.image, Math.round(a - part.anchor[0]) - left, Math.round(b - part.anchor[1]) - top);
  }
  layer.restore();
  ctx.drawImage(layer.canvas, left, top);
  return [left, top, layer.canvas.width, layer.canvas.height] as const;
}

const potLayer = document.createElement('canvas');
potLayer.width = 256;
potLayer.height = 352;
const potPen = potLayer.getContext('2d')!;

export function drawStove(ctx: CanvasRenderingContext2D, items: Item[], stove: number, progress: number, room: Room) {
  const item = items[stove];
  const { heat, steam, turn } = stoveState(progress);
  const [pot] = kitchenAnchors(item);
  const [u,v] = project(room, pot.x, pot.y, pot.z);
  const left = Math.round(u) - 128, top = Math.round(v) - 222;
  const pen = potPen;
  pen.clearRect(0, 0, potLayer.width, potLayer.height);
  pen.save();
  const hot = assets.get('boil_' + item.angle);
  if (hot?.image.naturalWidth) {
    const [a,b] = project(room, ...center(item));
    pen.globalAlpha = heat;
    pen.drawImage(hot.image, Math.round(a - hot.anchor[0]) - left, Math.round(b - hot.anchor[1]) - top);
  }

  pen.translate(u-left,v-top-2);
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
  return compositeEffect(ctx, pen, items, stove, room, left, top);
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

const foodLayer = document.createElement('canvas');
const food = foodLayer.getContext('2d')!;
export function drawAssembly(ctx: CanvasRenderingContext2D, items: Item[], prep: number, step: number, room: Room) {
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
  return compositeEffect(ctx, food, items, prep, room, Math.round(u - anchor[0]), Math.round(v - anchor[1]));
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
