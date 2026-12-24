import { doorVisibility } from '../lab/sightline';
import { shopDoor, shopReady } from './shop-door';
import lobbyPlan from './lobby.json';
import { hitsServiceDoor, serviceDoor, serviceLanding } from '../lab/service-door';
import { drawRunner } from '../lab/interior';
import { paintSkyline } from '../../shared/lib/skyline';
import { dimensions, project } from '../lab/camera';
import { draw, drawActor, ready, prepareDoor, prepareKitchen } from '../lab/room';
import { Chef } from '../lab/chef';
import { Diners, cookStart } from '../lab/komachi';
import type { Cell } from '../lab/path';
import { Game } from '../../entities/shift';
import { Motion } from '../shift/motion';
import { createStage } from '../shift/figures';
import { readKit } from '../shift/kit';
import runner from '../../../art/shift/runner.bin?url';
import { rooms, spawn, walk, type Exit } from './route';
import { glow, lobby, sprite } from './interior';
import { camera, crossing, duration, ease, offsets, position, serviceOpening, shopOpening, world, type Crossing } from './transit';
import { clipOpening } from './threshold';
import quartersUrl from '../../../art/home/quarters.webp';

const quarters = new Image();
quarters.src = quartersUrl;

const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const ctx = canvas.getContext('2d')!;
const backgrounds = rooms.map(room => Object.assign(document.createElement('canvas'), dimensions(room)));
const cacheKeys = rooms.map(() => '');
let trip: Crossing | undefined;
const nav = document.querySelector('nav')!;
const status = document.querySelector('output')!;
const launch = document.querySelector('footer button') as HTMLButtonElement;
const kit = readKit();
const actor = new Game(kit.loadout, kit.armored);
const motion = new Motion(false);
let stage: Awaited<ReturnType<typeof createStage>>;
const hall = rooms[1];
prepareKitchen(hall.items);
prepareDoor(hall.items.find(i => i.kind === 'komachi')!);
const diners = new Diners();
const chef = new Chef(hall.items, cookStart, hall);
let index = 0, area = rooms[0], pos: Cell = { ...spawn }, path: Cell[] = [];
let destination: Exit | undefined;
let scale = 1, left = 0, top = 0, time = 0, previous = 0, angle = Math.PI / 2;

const at = (p: Cell) => project(area, p.x + .5, p.y + .5);
const marker = (e: Exit) => area === hall && e.to === 0 ? project(hall,0,e.y+1) :
  index === 0 ? project(area,area.columns,e.y+1) : project(area,e.x+1,index === 1 ? area.rows : 0);

function resize() {
  const { clientWidth: w, clientHeight: h } = canvas;
  const dpi = Math.min(devicePixelRatio, 2);
  paintSkyline(document.querySelector('#sky')!, innerWidth, innerHeight, dpi);
  canvas.width = w * dpi;
  canvas.height = h * dpi;
  layoutControls();
}

function layoutControls() {
  const {clientWidth:w,clientHeight:h} = canvas;
  const view = camera(index,undefined,w,h);
  scale = view.scale;
  left = w/2 + (offsets[index].x-view.x)*scale;
  top = (h-42)/2 + (offsets[index].y-view.y)*scale;
  for (const [i, button] of Array.from(nav.children as HTMLCollectionOf<HTMLElement>).entries()) {
    const [u, v] = marker(area.exits[i]);
    const x = left + scale * u;
    button.style.left = Math.max(button.offsetWidth / 2 + 4, Math.min(w - button.offsetWidth / 2 - 4, x)) + 'px';
    const recessed = index === 2 || area.exits[i].to === 0;
    button.style.top = Math.max(0, Math.min(h - 40, top + scale * (v + (recessed ? -465 : 85)) - (recessed ? 36 : 0))) + 'px';
  }
}

function enter(next: number) {
  const origin = index;
  index = next;
  area = rooms[index];
  const entry = area.exits.find(e => e.to === origin) ?? spawn;
  pos = { x: entry.x, y: entry.y };
  trip = undefined;
  nav.hidden = false;
  canvas.classList.remove('travelling');
  path = [];
  destination = undefined;
  document.querySelector('h1')!.textContent = area.title;
  document.querySelector('small')!.textContent = index === 2 ? 'MEGATOWER' : 'KOMACHI';
  nav.replaceChildren();
  for (const exit of area.exits) {
    const button = document.createElement('button');
    button.className = exit.to < index ? 'back' : '';
    button.textContent = exit.to < index ? '← ' + exit.label : exit.label + ' →';
    button.onclick = () => go(exit, exit);
    nav.append(button);
  }
  launch.hidden = true;
  status.textContent = 'Коснись пола, чтобы идти, или выбери выход';
  layoutControls();
}

function go(target: Cell, exit?: Exit) {
  // Finish the current step before turning so a new tap cannot cut a corner.
  const start = path[0] ?? pos;
  const route = walk(area, start, target);
  if (!route) return;
  path = path.length ? [start, ...route] : route;
  destination = exit;
  launch.hidden = true;
  status.textContent = exit ? 'Идём · ' + exit.label : 'Коснись пола, чтобы идти, или выбери выход';
}

function move(dt: number) {
  if (trip) {
    trip.elapsed += dt;
    if (trip.elapsed >= duration) enter(trip.to);
    return;
  }
  if (path.length) {
    const next = path[0], dx = next.x - pos.x, dy = next.y - pos.y;
    const distance = Math.hypot(dx, dy), step = Math.min(distance, dt * 2.7);
    angle = Math.atan2(dx, dy);
    if (step === distance) pos = path.shift()!;
    else pos = { x: pos.x + dx * step / distance, y: pos.y + dy * step / distance };
  }
  if (!path.length && destination) {
    const { to } = destination;
    destination = undefined;
    if (to < rooms.length) {
      trip = crossing(index,to);
      angle = Math.atan2(trip.end.x-trip.start.x, trip.end.y-trip.start.y);
      nav.hidden = true;
      canvas.classList.add('travelling');
      return;
    }
    angle = Math.PI;
    status.textContent = 'Уровень 00 · Склад · «Тихий груз»';
    launch.textContent = 'Отправиться на миссию ↓';
    launch.hidden = false;
  }
}
launch.onclick = () => location.assign('./shift.html?from=komachi');

function backdrop(i: number) {
  const room = rooms[i], image = backgrounds[i];
  const frame = room === hall ? chef.frame : undefined;
  const key = frame ? [frame.door,frame.bowlOnTable,diners.key].join('/') : 'static';
  if (cacheKeys[i] === key) return image;
  cacheKeys[i] = key;
  const base = image.getContext('2d')!;
  if (i === 0) {
    base.drawImage(quarters,0,0);
    serviceLanding(base,room,room.columns,room.exits[0].y);
    glow(base,...project(room,4.485,.57,1.34),115,'#ff912a66');
    glow(base,...project(room,2.67,.36,1.39),108,'#38dfff30');
  } else if (frame) {
    draw(base,room,room.items,frame.door,diners.visits,frame.bowlOnTable);
  } else base.drawImage(lobby.interior,0,0);
  return image;
}

function player() {
  const p = trip ? position(trip) : world(index,pos);
  const [u,v] = project(hall,p.x+.5,p.y+.5);
  ctx.save();
  const shadow = ctx.createRadialGradient(0,0,0,0,0,111);
  shadow.addColorStop(0,'#000816bf');
  shadow.addColorStop(1,'#00081600');
  ctx.translate(u,v);
  ctx.scale(1,.5);
  ctx.fillStyle = shadow;
  ctx.fillRect(-111,-111,222,222);
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(u, v, 69, 34, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#06162799';
  ctx.fill();
  ctx.strokeStyle = '#77ffd5c9';
  ctx.lineWidth = 1.4 / Math.max(.18,scale);
  ctx.stroke();
  actor.player.pos = p;
  actor.player.route = trip ? [trip.end] : path;
  actor.player.facing = angle;
  motion.update(actor, time);
  // Komachi uses 256 px per tile, the warehouse uses 192.
  const frame = stage(0, motion.bones, motion.yaw);
  if (!trip && rooms[index] === hall) drawRunner(ctx,frame,p.x+.5,p.y+.5);
  else if (!trip && index === 2) {
    ctx.save();
    ctx.translate(offsets[index].x,offsets[index].y);
    lobby.drawRunner(ctx,frame,pos.x+.5,pos.y+.5);
    ctx.restore();
  }
  else ctx.drawImage(frame, u - 256, v - 304 * 4 / 3, 512, 512);
}

function guidance() {
  for (const exit of area.exits) {
    if (index !== 1 || exit.to === 0) continue;
    const [u, v] = at(exit);
    ctx.save();
    ctx.translate(u, v);
    ctx.transform(exit.y === area.rows - 1 ? -1 : 1, .5, 0, 1, 0, 0);
    ctx.fillStyle = '#9fffe3';
    for (let i = 0; i < 2; i++) {
      const x = 12 + i * 32;
      ctx.beginPath();
      ctx.moveTo(x - 23, -17);
      ctx.lineTo(x, 0);
      ctx.lineTo(x - 23, 17);
      ctx.lineTo(x - 10, 17);
      ctx.lineTo(x + 13, 0);
      ctx.lineTo(x - 10, -17);
      ctx.fill();
    }
    ctx.restore();
  }
  for (const p of [...area.exits, ...path]) {
    if ('to' in p && (index === 0 || p.to === 0)) continue;
    const [u, v] = at(p);
    const exit = 'to' in p;
    ctx.fillStyle = exit ? '#73ffde77' : '#aaffea';
    ctx.beginPath();
    ctx.ellipse(u, v, exit ? 67 : 14, exit ? 32 : 7, 0, 0, Math.PI * 2);
    if (exit) {
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#93ffde';
      ctx.stroke();
    }
    ctx.fill();
  }
}

function paintRoom(i: number, opacity: number, service: number, passageOpen = 0) {
  const sharedDoor = trip && i === Math.max(trip.from,trip.to);
  if (opacity <= 0 && !sharedDoor) return;
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.save();
  if (i === 2) {
    // The vending machine and wall returns stand in front of this frame.
    const {shop} = lobbyPlan;
    ctx.save();
    ctx.translate(offsets[i].x,offsets[i].y);
    ctx.globalAlpha = sharedDoor ? .1+.9*opacity : opacity;
    shopDoor(ctx,rooms[i],shop.x,shop.y,passageOpen,1);
    ctx.restore();
  }
  if (i === 1 && service) clipOpening(ctx,service);
  ctx.drawImage(backdrop(i),offsets[i].x,offsets[i].y);
  ctx.restore();
  ctx.translate(offsets[i].x,offsets[i].y);
  if (!trip) guidance();
  const actors: { depth: number; paint: () => void }[] = [];
  if (!trip) actors.push({depth:pos.x+pos.y+1,paint:()=>{
    ctx.save();
    ctx.translate(-offsets[i].x,-offsets[i].y);
    player();
    ctx.restore();
  }});
  const area = rooms[i];
  if (area === hall) {
    // The same frame stays at the landing edge when the kitchen fades in.
    serviceDoor(ctx,area,0,area.exits[0].y,service,sharedDoor ? .09+.91*opacity : opacity);
    const cook = chef.frame;
    actors.push({ depth: cook.x + cook.y + 1, paint: () => drawActor(area.items, cook, area, ctx) });
    const walker = diners.walker;
    if (walker) actors.push({
      depth: walker.x + walker.y, paint: () => drawActor(area.items, walker, area, ctx)
    });
    for (let i = 0; i < 5; i++) {
      const t = (time * .48 + i / 5) % 1;
      const [x, y] = project(area, .5, 7.45, 1.4 + t);
      glow(ctx, x + 17 * Math.sin(t * 7), y, 28 + 32 * t, '#fff5cd38');
    }
  }
  if (i === 2) {
    const {expansion} = lobbyPlan;
    const x = (time * 1.6) % area.columns;
    if (x > 0 && x < area.columns) actors.push({
      depth: x + expansion.y + .5, paint: () => {
        ctx.save();
        ctx.globalAlpha *= Math.min(1, Math.max(0,x-1), area.columns - x);
        sprite(ctx, 'courier_' + Math.floor(x % 1 * 8) + '_90', ...project(area, x, expansion.y+.5));
        ctx.restore();
      }
    });
  }
  actors.sort((a, b) => a.depth - b.depth).forEach(a => a.paint());
  const playerFeet = {x:pos.x+.5,y:pos.y+.5};
  if (i === 0 && !trip) {
    const y = area.exits[0].y;
    const visibility = doorVisibility(area,{x:area.columns,y:y+1},[playerFeet]);
    serviceDoor(ctx,area,area.columns,y,service,visibility);
  }
  if (i === 1 && (!trip || Math.max(trip.from,trip.to) === 1)) {
    const x = area.exits[1].x;
    const sight = diners.sightlines;
    if (!trip) sight.push(playerFeet);
    const visibility = doorVisibility(area,{x:x+1,y:area.rows},sight);
    shopDoor(ctx,area,x,area.rows,Math.max(diners.door,shopOpening(index,pos,trip)),visibility);
  }
  ctx.restore();
}

function render(now: number) {
  const dt = Math.min(.08,(now-previous)/1000);
  previous = now;
  time += dt;
  move(dt);
  if (area === hall || trip) {
    chef.tick(dt);
    diners.tick(dt);
  }
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const view = camera(index,trip,w,h);
  ctx.resetTransform();
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.scale(canvas.width/w,canvas.height/h);
  ctx.translate(w/2,(h-42)/2);
  ctx.scale(view.scale,view.scale);
  ctx.translate(-view.x,-view.y);
  const service = serviceOpening(index,pos,trip);
  if (trip) {
    const front = Math.max(trip.from,trip.to);
    const t = trip.elapsed/duration;
    const arriving = ease(Math.min(1,t/.32));
    const leaving = ease(Math.min(1,(1-t)/.32));
    const passage = shopOpening(index,pos,trip);
    paintRoom(front-1,front === index ? arriving : leaving,service,passage);
    const feet = position(trip);
    const behindDoor = front === 1 ? feet.x+.5<0 : feet.y+.5<hall.rows;
    if (behindDoor) player();
    const reveal = front === index ? 1-t : t;
    // Keep Ren visible as the kitchen wall passes in front of him.
    paintRoom(front,ease(Math.min(1,reveal/(front === 1 ? .5 : .32))),service,passage);
    if (!behindDoor) player();
  } else paintRoom(index,1,service);
  requestAnimationFrame(render);
}

Promise.all([ready, createStage([runner]), quarters.decode(), lobby.interiorReady, shopReady]).then(([, drawModel]) => {
  stage = drawModel;
  enter(0);
  new ResizeObserver(resize).observe(canvas);
  canvas.onclick = event => {
    if (trip) return;
    const u = (event.offsetX - left) / scale, v = (event.offsetY - top) / scale;
    const exit = area.exits.find(e => {
      if (index === 0 || e.to === 0) return hitsServiceDoor(area,index === 0 ? area.columns : 0,e.y,u,v);
      const [a, b] = marker(e);
      const elevation = b+(u-a)/2-v;
      return Math.abs(u-a)<128 && elevation >= -12 && elevation < (index===2 ? 465 : 122);
    });
    if (exit) return go(exit, exit);
    const [a, b] = project(area, 0, 0);
    go({ x: Math.floor((u - a) / 256 + (v - b) / 128), y: Math.floor((v - b) / 128 - (u - a) / 256) });
  };
  requestAnimationFrame(render);
}).catch(error => {
  console.error(error);
  status.textContent = 'Не удалось загрузить этаж. Обнови страницу.';
});
