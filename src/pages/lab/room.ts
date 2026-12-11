import { project } from './camera';
import { type Room, cells, conflict, keyOf, order, points, size, specs, type Item } from './layout';
import manifest from '../../../art/komachi-room/manifest.json';
import lantern from './lantern.png';
import stool from './stool.png';
import ren from '../../../art/komachi-chef/idle_0.json';
import type { Chef } from './chef';

const tiles = import.meta.glob<string>([
  '../../../art/komachi-room/floor/*[0-3].png',
  '../../../art/komachi-room/wall/{tile,menu,extract}_0.png',
  '../../../art/komachi-room/wall/{tile,menu,slats,window}_90.png',
  '../../../art/komachi-room/trim/{corner,end,edge_x,edge_y,threshold_x,threshold_y}.png',
  '../../../art/komachi-night/{chair,table}/*_[0-9]*.png',
  '../../../art/komachi-cold/komachi_[0-9]*.png',
  '../../../art/komachi-line/vending/vending_[0-9]*.png',
  '../../../art/komachi-2099/*/*_[0-9]*.png',
  '../../../art/komachi-service/bar/bar_[0-9]*.png',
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
// Extra Blender renders are centered at z = 0.45 and 2.45 respectively.
register('stool', stool, [96, 112 + .45 * 156.76734]);
register('lantern', lantern, [96, 112 + 2.45 * 156.76734]);
const poses = import.meta.glob<string>([
  '../../../art/komachi-chef/{idle,cook,serve}_[0-9]*.png', './ren/*.webp',
], { eager:true, import:'default' });
for (const [path,url] of Object.entries(poses)) {
  register(path.split('/').pop()!.split('.')[0],url,ren.anchorGroundCenter);
}
export const ready = Promise.all([...assets.values()].map(({ image }) => image.decode()));

const [width, height] = manifest.tilePx;
export function draw(ctx: CanvasRenderingContext2D, layers: { walls: boolean; furniture: boolean; grid: boolean }, items: Item[], selected: number, room: Room) {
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
    if (i !== selected) sprite(keyOf(items[i]), ...center(items[i]));
  }
  ctx.restore();
  if (!active) return;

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
[actor.width,actor.height] = ren.spriteSize;
const pen = actor.getContext('2d')!;
export function drawChef(ctx: CanvasRenderingContext2D, items: Item[], frame: Chef['frame'], room: Room) {
  const {image,anchor} = assets.get(frame.sprite)!;
  const x = frame.x+.5, y = frame.y+.5;
  const [u,v] = project(room,x,y);
  const left = Math.round(u-anchor[0]), top = Math.round(v-anchor[1]);
  pen.clearRect(0,0,actor.width,actor.height);
  pen.fillStyle = '#21171155';
  pen.beginPath();
  pen.ellipse(anchor[0],anchor[1],68,31,0,0,Math.PI*2);
  pen.fill();
  pen.drawImage(image,0,0);
  pen.save();
  pen.globalCompositeOperation = 'destination-out';
  for (const item of items) {
    const [a,b] = center(item);
    if (a+b <= x+y) continue;
    const [i,j] = project(room,a,b);
    const part = assets.get(keyOf(item))!;
    pen.save();
    // At the counter the bowl and hands reach over the near edge.
    if (item.kind === 'bar' && frame.sprite.startsWith('serve')) {
      pen.beginPath();
      pen.rect(0,anchor[1]-141,actor.width,actor.height);
      pen.clip();
    }
    pen.drawImage(part.image,Math.round(i-part.anchor[0])-left,Math.round(j-part.anchor[1])-top);
    pen.restore();
  }
  pen.restore();
  ctx.drawImage(actor,left,top);
  return [left,top,actor.width,actor.height] as const;
}
