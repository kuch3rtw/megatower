import type { ReturnTrip } from '../shift/runtime';
import hubCss from './style.css?inline';
import { journey } from './journey';
import { liftDoors, liftReady, cabinReady, releaseLift, reloadLift, loadLanding } from './lift-view';
import { arrive } from './arrival';
import { FurnitureAction, actions, fixtureAt, focus, hints, names, use, type Fixture } from './furnishings';
import { furnitureReady, furnishings } from './furniture-view';
import { inspect } from './inspect';
import { crawlPath } from '../../shared/ui/crawl-icon';
import { ductAnchor, ductFrame, ductTime, ductTrip, hatch, type DuctFrame } from './duct';
import { releaseDuct, loadDuct, drawDuct, drawHatch, plantFrame } from './duct-view';
import { labelWidth, paintLabel } from '../../shared/ren/label';
import { releaseGuidance, showWalk } from './guidance';
import { groundContact, walkColor } from '../../shared/ren/walk';
import { createSilhouette, renCommand, type RenCommand } from '../../shared/ren/tap';
import { createRenMenu } from '../../shared/ren/menu';
import { doorVisibility } from '../lab/sightline';
import { shopDoor, shopReady } from './shop-door';
import lobbyPlan from './lobby.json';
import { hitsServiceDoor, serviceDoor, serviceLanding } from '../lab/service-door';
import { clearJambs, rebuildJambs, createInterior, sceneFor } from '../lab/interior';
import { paintSkyline } from '../../shared/lib/skyline';
import { dimensions, project } from '../lab/camera';
import { suspendKomachi, drawKitchen, seatedLayer, drawInterior, drawActor, ready } from '../lab/room';
import { chef, cooking } from '../lab/main';
import { Diners, diningStart } from '../lab/komachi';
import type { Cell } from '../lab/path';
import { inside } from '../lab/layout';
import { Game, walkStillOpen } from '../../entities/shift';
import { Motion } from '../shift/motion';
import { createStage } from '../shift/figures';
import { readKit } from '../shift/kit';
import runner from '../../../art/shift/runner.bin?url';
import { approach, rooms, spawn, walk, planWalk, type Exit } from './route';
import { glow, lobby, sprite } from './interior';
import { camera, crossing, duration, ease, offsets, origins, position, diningOpening, serviceOpening, shopOpening, world, type Crossing } from './transit';
import { clipOpening } from './threshold';
import quartersUrl from '../../../art/home/quarters.webp';
import quartersDepth from '../../../art/home/quartersDepth.png';
import quartersBounds from '../../../art/home/quarters.bounds.json';

const hubStyle=document.createElement('style');
hubStyle.id='hub-style';
hubStyle.textContent=hubCss;
document.head.append(hubStyle);
let lifetime=new AbortController();
const observer=new ResizeObserver(resize);
let travel:ReturnType<typeof journey>|undefined;
let docking=false;
const quarters = createInterior(rooms[0],quartersUrl,quartersDepth,quartersBounds);

const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const ctx = canvas.getContext('2d')!;
const display = ctx;
const backgrounds = rooms.map(room => Object.assign(document.createElement('canvas'), dimensions(room)));
const cacheKeys = rooms.map(() => '');
let trip: (Crossing & {duct?:boolean}) | undefined;
let doorFaded = false;
let displaced = false;
let sliding = 0;
const slideDuration = .65;
function exits() {
  const door = displaced && hatch(index);
  return door ? [...area.exits,door] : area.exits;
}

let press: {id:number; x:number; y:number; command?:RenCommand; fixture?:Fixture} | undefined;
const nav = document.querySelector('nav')!;
const status = document.querySelector('output')!;
const launch = document.querySelector('footer button') as HTMLButtonElement;
const kit = readKit();
const actor = new Game(kit.loadout, kit.armored);
const motion = new Motion(false);
let stage: Awaited<ReturnType<typeof createStage>> | undefined;
const [,kitchen,hall] = rooms;
const diners = new Diners(new URLSearchParams(location.search).get('service'));
let index = 0, area = rooms[0], pos: Cell = { ...spawn }, path: Cell[] = [];
const furniture = new FurnitureAction();
let pending:Fixture | undefined;
let destination: Exit | undefined;
let preview: Cell | Exit | undefined;
const silhouette = createSilhouette();
let menu = createRenMenu(lifetime.signal);
let saved: { path: Cell[]; destination?: Exit; pending?:Fixture } | undefined;
let scale = 1, left = 0, top = 0, time = 0, previous = 0, angle = Math.PI / 2;

const at = (p: Cell) => project(area, p.x + .5, p.y + .5);
const sideDoor = (e: Cell) => 'to' in e && typeof e.to === 'number' && Math.max(index,e.to) <= 2;
const marker = (e: Exit) => sideDoor(e)
  ? project(area,e.to < index ? 0 : area.columns,e.y+1)
  : project(area,e.x+1,index === 2 ? area.rows : 0);

function resize() {
  const { clientWidth: w, clientHeight: h } = canvas;
  const dpi = Math.min(devicePixelRatio, 2);
  paintSkyline(document.querySelector('#sky')!, innerWidth, innerHeight, dpi);
  canvas.width = w * dpi;
  canvas.height = h * dpi;
  if (!travel) layoutControls();
}

function layoutControls() {
  const {clientWidth:w,clientHeight:h} = canvas;
  const view = camera(index,undefined,w,h);
  scale = view.scale;
  left = w/2 + (offsets[index].x-view.x)*scale;
  top = (h-42)/2 + (offsets[index].y-view.y)*scale;
  for (const [i, button] of Array.from(nav.children as HTMLCollectionOf<HTMLElement>).entries()) {
    const exit = exits()[i];
    const [u, v] = exit.duct ? at(exit) : marker(exit);
    let x = left + scale * u;
    // The short front edge in the quarters carries two adjacent controls.
    if (exit.duct && index===0) {
      const door = nav.firstElementChild as HTMLElement;
      x = Math.min(x,door.offsetLeft-(door.offsetWidth+button.offsetWidth)/2-8);
    }
    button.style.left = Math.max(button.offsetWidth / 2 + 4, Math.min(w - button.offsetWidth / 2 - 4, x)) + 'px';
    if (exit.duct) {
      button.style.top = index===0 ? (nav.firstElementChild as HTMLElement).style.top
        : Math.min(h-button.offsetHeight,top+scale*(v+178))+'px';
      continue;
    }
    const recessed = index === 3 || exit.to < index;
    button.style.top = Math.max(0, Math.min(h - 40, top + scale * (v + (recessed ? -465 : 85)) - (recessed ? 36 : 0))) + 'px';
  }
}

function enter(next: number, start?: Cell, revealed=false) {
  displaced = revealed;
  saved = preview = undefined;
  menu.close();
  const origin = index;
  index = next;
  area = rooms[index];
  const entry = start ?? area.exits.find(e => e.to === origin) ?? spawn;
  pos = { x: entry.x, y: entry.y };
  trip = undefined;
  nav.hidden = false;
  canvas.classList.remove('travelling');
  path = [];
  destination = undefined;
  document.querySelector('h1')!.textContent = area.title;
  document.querySelector('small')!.textContent = index === 3 ? 'MEGATOWER' : 'KOMACHI';
  nav.replaceChildren();
  for (const exit of exits()) {
    const button = document.createElement('button');
    button.className = exit.duct ? 'duct' : exit.to < index ? 'back' : '';
    button.textContent = exit.duct ? exit.label : exit.to < index ? '← ' + exit.label : exit.label + ' →';
    if (exit.duct) {
      const icon = document.createElementNS('http://www.w3.org/2000/svg','svg');
      icon.setAttribute('viewBox','0 0 32 32');
      icon.setAttribute('aria-hidden','true');
      const arrow = document.createElementNS(icon.namespaceURI,'path');
      arrow.setAttribute('d',crawlPath);
      icon.append(arrow);
      button.prepend(icon);
    }
    button.onpointerdown = e => {
      if (e.isPrimary && e.button===0) preview = exit;
    };
    button.onpointerup = button.onpointercancel = button.onpointerleave = () => { preview = undefined; };
    button.onclick = () => go(exit, exit);
    nav.append(button);
  }
  launch.hidden = true;
  status.textContent = index===0 ? 'Коснись предмета, чтобы выбрать действие' : 'Пол — идти · Рэн — меню или остановка';
  if (!travel) layoutControls();
}

function go(target: Cell, exit?: Exit, action?:Fixture) {
  const route = planWalk(area,pos,path[0],target,displaced);
  if (!route) return;
  saved = undefined;
  menu.close();
  if (furniture.current) furniture.leaving=true;
  pending=action;
  path = route;
  destination = exit;
  launch.hidden = true;
  status.textContent = exit ? 'Идём · ' + exit.label : path.length ? 'Коснись Рэна, чтобы остановиться' : 'Коснись Рэна, чтобы открыть меню';
}

function resume() {
  if (!saved || trip) return;
  if (!walkStillOpen(pos,saved.path,(a,b) => walk(area,a,b,displaced))) {
    status.textContent = 'Проход закрыт · Выбери другой путь';
    return;
  }
  ({path,destination,pending} = saved);
  saved = undefined;
  status.textContent = destination ? 'Идём · '+destination.label : 'Коснись Рэна, чтобы остановиться';
}

function move(dt: number) {
  if (furniture.current) {
    const done=furniture.tick(dt);
    if (done) {
      status.textContent=done==='safe' ? 'Сейф открыт' : done==='board' ? 'Записи Рэна' : 'Коснись пола, чтобы встать';
      if (done==='board') {
        inspect(done,quarters.interior);
        furniture.leaving=true;
      }
      if (done==='desk') {
        launch.textContent='Читать почту';
        launch.hidden=false;
      }
    }
    return;
  }
  if (sliding) {
    sliding = Math.max(0,sliding-dt);
    if (!sliding) {
      enter(index,pos,!displaced);
      status.textContent = displaced ? 'Коснись люка, чтобы спуститься' : 'Кашпо на месте';
    }
    return;
  }
  if (trip) {
    trip.elapsed += dt;
    if (trip.elapsed >= (trip.duct ? ductTime : duration)) enter(trip.to,trip.duct ? hatch(trip.to) : undefined,!!trip.duct);
    return;
  }
  if (path.length) {
    const next = path[0], dx = next.x - pos.x, dy = next.y - pos.y;
    const distance = Math.hypot(dx, dy), step = Math.min(distance, dt * (actor.player.quiet ? 1.56 : 2.7));
    angle = Math.atan2(dx, dy);
    if (step === distance) {
      pos = path.shift()!;
      if (!path.length && !destination) status.textContent = 'Коснись пола, чтобы идти, или выбери выход';
    }
    else pos = { x: pos.x + dx * step / distance, y: pos.y + dy * step / distance };
  }
  if (!path.length && pending) {
    const id=pending;
    pending=undefined;
    furniture.start(id);
    angle=id==='bunk' ? Math.PI/2 : id==='board' ? Math.atan2(.88,-1.34) : Math.PI;
    status.textContent=names[id];
    menu.close();
    return;
  }
  if (!path.length && destination) {
    if (destination.movePlant) {
      destination = undefined;
      press = preview = undefined;
      nav.hidden = true;
      sliding = slideDuration;
      const door = hatch(index)!;
      angle = Math.atan2(door.x-pos.x,door.y-pos.y);
      status.textContent = 'Сдвигаем кашпо';
      return;
    }
    const { to, duct } = destination;
    destination = undefined;
    if (to < rooms.length) {
      press = preview = undefined;
      trip = duct ? ductTrip(index) : crossing(index,to);
      if (duct) {
        document.querySelector('h1')!.textContent = 'Вентиляция';
        status.textContent = 'По лазу · ' + rooms[to].title;
        document.querySelector('small')!.textContent = 'MEGATOWER';
      }
      angle = Math.atan2(trip.end.x-trip.start.x, trip.end.y-trip.start.y);
      nav.hidden = true;
      canvas.classList.add('travelling');
      return;
    }
    angle = Math.PI;
    startTravel();
  }
}
launch.onclick = () => inspect('desk',quarters.interior);

function startTravel() {
  menu.close();
  press=preview=undefined;
  actor.player.quiet=false;
  let reload:ReturnType<typeof suspendKomachi>|undefined;
  travel=journey(canvas,nav,status,{
    suspend(){
      reload=suspendKomachi();
      clearJambs();
      releaseGuidance(rooms);
      for (let i=0;i<rooms.length;i++) {
        interior(i).release();
        backgrounds[i].width=0;
        cacheKeys[i]='';
      }
    },
    async resume(){
      await Promise.all([reload?.(),...rooms.map((room,i)=>{
        Object.assign(backgrounds[i],dimensions(room));
        return interior(i).load();
      })]);
      rebuildJambs();
      reload=undefined;
    },
    home(){
      travel=undefined;
      nav.classList.remove('lift-controls');
      angle=0;
      enter(3,pos,displaced);
    },
    runner(p,heading,moving){
      actor.player.pos=p;
      actor.player.route=moving ? [p] : [];
      actor.player.facing=heading;
      motion.update(actor,time);
      return stage!(0,motion.bones,motion.yaw);
    },
    lobby(){
      shopDoor(ctx,area,lobbyPlan.shop.x,0,0,1);
      ctx.drawImage(backdrop(3),0,0);
      if(displaced) drawHatch(ctx,3,0);
      const plant=plantFrame(3,Number(displaced));
      if(plant) ctx.drawImage(plant.image,plant.left,plant.top);
    },
    async begin(){
      docking=true;
      observer.disconnect();
      try {
        await arrive(canvas,prepareReturn,restoreReturn);
      } catch(error) {
        console.error(error);
        docking=false;
        observer.observe(canvas);
        requestAnimationFrame(render);
        throw error;
      }
      lifetime.abort();
      releaseLift();
      releaseDuct();
      releaseGuidance(rooms);
      canvas.width=0;
      stage=undefined;
    }
  });
}

function backdrop(i: number) {
  const room = rooms[i], image = backgrounds[i];
  const frame = room === kitchen ? chef.frame : undefined;
  const key = frame ? [frame.door,frame.bowlOnTable].join('/') : 'static';
  if (cacheKeys[i] === key) return image;
  cacheKeys[i] = key;
  const base = image.getContext('2d')!;
  if (i === 0) {
    base.drawImage(quarters.interior,0,0);
    serviceLanding(base,room,room.columns,room.exits[0].y);
    glow(base,...project(room,4.485,.57,1.34),115,'#ff912a66');
    glow(base,...project(room,3.5,.36,1.39),108,'#38dfff30');
  } else if (frame) {
    drawKitchen(base,room,room.items,frame.door,frame.bowlOnTable);
    serviceLanding(base,room,room.columns,room.exits[1].y);
  } else base.drawImage(lobby.interior,0,0);
  return image;
}

const ground = Object.assign(document.createElement('canvas'),{width:240,height:120}).getContext('2d')!;
function interior(i:number) {
  return i===0 ? quarters : i===3 ? lobby : sceneFor(rooms[i]);
}
function player(roomIndex = index) {
  const p = trip ? position(trip) : world(index,pos);
  const pose = furniture.current ? furniture.pose : undefined;
  const x = p.x-origins[roomIndex].x+.5+(pose?.dx??0), y = p.y-origins[roomIndex].y+.5+(pose?.dy??0);
  const room = rooms[roomIndex];
  const scene = interior(roomIndex);
  const [u,v] = project(room,x,y);
  ctx.save();
  ctx.translate(offsets[roomIndex].x,offsets[roomIndex].y);
  groundContact(ground,scale*4/3,pose ? 'transparent' : undefined);
  const gx = Math.round(u-ground.canvas.width/2), gy = Math.round(v-ground.canvas.height/2);
  scene.occlude(ground,x,y,gx,gy,'floor');
  ctx.drawImage(ground.canvas,gx,gy);
  actor.player.pos = p;
  actor.player.route = trip ? [trip.end] : pose ? [] : path;
  actor.player.facing = angle;
  motion.update(actor,time,undefined,undefined,pose);
  // Komachi uses 256 px per tile, the warehouse uses 192.
  const frame = stage!(0, motion.bones, motion.yaw);
  const visible = scene.drawRunner(ctx,frame,x,y);
  ctx.restore();
  if (!trip) {
    silhouette.paint(visible,left+(u-256)*scale,top+(v-304*4/3)*scale,512*scale);
  }
}

function guidance() {
  for (const exit of area.exits) {
    if (index !== 2 || exit.to === 1) continue;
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
  for (const p of area.exits) {
    if (sideDoor(p) || p===destination || p===preview) continue;
    const [u, v] = at(p);
    ctx.fillStyle = '#73ffde77';
    ctx.beginPath();
    ctx.ellipse(u,v,67,32,0,0,Math.PI*2);
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#93ffde';
    ctx.stroke();
    ctx.fill();
  }
  const steps = preview && planWalk(area,pos,path[0],preview,displaced);
  showWalk(ctx,area,interior(index).depth,scale,pos,path,steps);
  if (preview && inside(preview.x,preview.y,area)) {
    const text = steps ? ('label' in preview ? preview.label : 'Идти') : 'Нет прохода';
    ctx.save();
    ctx.scale(1/scale,1/scale);
    paintLabel(ctx,(canvas.clientWidth/2-left),20-top,labelWidth(ctx,text),text,steps ? walkColor : '#ffca76');
    ctx.restore();
  }
  return steps ? preview : path.at(-1);
}

function cover(frame: HTMLCanvasElement | HTMLImageElement, x:number, y:number, alpha:number) {
  silhouette.cover(frame,left+x*scale,top+y*scale,frame.width*scale,frame.height*scale,alpha);
}

// The aperture is transparent in the dining render. Sample the neighbouring
// room at its actual world offset, including the cook and moving utensils.
function kitchenWindow() {
  const end = hall.exits[0].y;
  const start = end-kitchen.sideLanding!.y;
  ctx.save();
  ctx.translate(offsets[2].x,offsets[2].y);
  ctx.beginPath();
  ctx.moveTo(...project(hall,0,start,1.12));
  ctx.lineTo(...project(hall,0,end,1.12));
  ctx.lineTo(...project(hall,0,end,2.44));
  ctx.lineTo(...project(hall,0,start,2.44));
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = '#122933';
  ctx.fill();
  ctx.translate(offsets[1].x-offsets[2].x,offsets[1].y-offsets[2].y);
  ctx.drawImage(backdrop(1),0,0);
  const frame = chef.frame;
  cooking(ctx,frame);
  drawActor(kitchen.items,frame,kitchen,ctx);
  ctx.restore();
}

function paintRoom(i: number, opacity: number, openings: number[], vent?:DuctFrame, ctx=display) {
  const sharedDoor = trip && i === Math.max(trip.from,trip.to);
  if (opacity <= 0 && !sharedDoor) return;
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.save();
  if (i === 3) {
    // The vending machine and wall returns stand in front of this frame.
    const {shop} = lobbyPlan;
    ctx.save();
    ctx.translate(offsets[i].x,offsets[i].y);
    ctx.globalAlpha = sharedDoor ? .1+.9*opacity : opacity;
    shopDoor(ctx,rooms[i],shop.x,shop.y,openings[i],1);
    ctx.restore();
  }
  if ((i === 1 || i === 2) && openings[i]) clipOpening(ctx,i,openings[i]);
  if (rooms[i] === hall) {
    if (!trip || Math.min(trip.from,trip.to) !== 1) kitchenWindow();
    ctx.translate(offsets[i].x,offsets[i].y);
    drawInterior(ctx,hall);
  } else ctx.drawImage(backdrop(i),offsets[i].x,offsets[i].y);
  ctx.restore();
  ctx.translate(offsets[i].x,offsets[i].y);
  const area = rooms[i];
  const progress = ease(sliding/slideDuration);
  const shifted = vent ? 1 : i!==index ? 0 : sliding
    ? (displaced ? progress : 1-progress)
    : Number(displaced);
  if (shifted>0) drawHatch(ctx,i,vent?.open ?? 0);
  // The rear jamb restores part of the floor. Finish it before painting the route.
  if (area === kitchen || area === hall) {
    serviceDoor(ctx,area,0,area.exits[0].y,openings[i],sharedDoor ? .09+.91*opacity : opacity);
  }
  if (i===3) liftDoors(ctx);
  if (i===0) furnishings(ctx,quarters.depth,furniture);
  const target = trip ? undefined : guidance();
  const actors: { depth: number; paint: () => void }[] = [];
  const plant = plantFrame(i,shifted);
  if (plant) actors.push({depth:plant.depth,paint:()=>{
    ctx.drawImage(plant.image,plant.left,plant.top);
    if (!trip) cover(plant.image,plant.left,plant.top,ctx.globalAlpha);
  }});
  if (!trip) actors.push({depth:pos.x+pos.y+1,paint:()=>{
    ctx.save();
    ctx.translate(-offsets[i].x,-offsets[i].y);
    player();
    ctx.restore();
  }});
  if (area === kitchen) {
    const cook = chef.frame;
    cooking(ctx,cook);
    actors.push({ depth: cook.x + cook.y + 1, paint: () => drawActor(area.items, cook, area, ctx, cover) });
  }
  if (area === hall) {
    for (const guest of diners.visits) {
      const layer = seatedLayer(area,guest);
      if (!layer) continue;
      actors.push({depth:layer.depth,paint:()=>{
        ctx.drawImage(layer.image,layer.left,layer.top);
        cover(layer.image,layer.left,layer.top,ctx.globalAlpha);
      }});
    }
    const walker = diners.walker;
    if (walker) actors.push({
      depth: walker.x + walker.y, paint: () => drawActor(area.items, walker, area, ctx, cover)
    });
  }
  if (i === 3) {
    const {expansion} = lobbyPlan;
    const x = (time * 1.6) % area.columns;
    if (x > 0 && x < area.columns) actors.push({
      depth: x + expansion.y + .5, paint: () => {
        ctx.save();
        ctx.globalAlpha *= Math.min(1, Math.max(0,x-1), area.columns - x);
        const courier = sprite(ctx, 'courier_' + Math.floor(x % 1 * 8) + '_90', ...project(area, x, expansion.y+.5));
        cover(courier.image,courier.x,courier.y,ctx.globalAlpha);
        ctx.restore();
      }
    });
  }
  actors.sort((a, b) => a.depth - b.depth).forEach(a => a.paint());
  const feet = vent?.p ?? (trip ? position(trip) : world(index,pos));
  const playerFeet = {x:feet.x-origins[i].x+.5,y:feet.y-origins[i].y+.5};
  if (i <= 1 && (!trip || vent || Math.max(trip.from,trip.to) === i)) {
    const y = area.exits.at(-1)!.y;
    const visibility = doorVisibility(area,{x:area.columns,y:y+1},[playerFeet],target);
    if (i===0) doorFaded=visibility<.4;
    serviceDoor(ctx,area,area.columns,y,openings[i+1],visibility*opacity);
  }
  if (i === 2 && (!trip || Math.max(trip.from,trip.to) === 2)) {
    const x = area.exits[1].x;
    const sight = diners.sightlines;
    sight.push(playerFeet);
    const visibility = doorVisibility(area,{x:x+1,y:area.rows},sight,target);
    shopDoor(ctx,area,x,area.rows,Math.max(diners.door,openings[3]),visibility);
  }
  ctx.restore();
}

function render(now: number) {
  const dt = Math.min(.08,(now-previous)/1000);
  previous = now;
  time += dt;
  if (!travel) move(dt);
  if (travel) {
    travel.frame(dt);
    if (!docking) requestAnimationFrame(render);
    return;
  }
  if (area === hall || area === kitchen || trip) {
    chef.tick(dt);
    diners.tick(dt);
  }
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const vent = trip?.duct ? ductFrame(trip,w,h) : undefined;
  const view = vent?.view ?? camera(index,trip,w,h);
  ctx.resetTransform();
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.scale(canvas.width/w,canvas.height/h);
  ctx.translate(w/2,(h-42)/2);
  ctx.scale(view.scale,view.scale);
  ctx.translate(-view.x,-view.y);
  silhouette.clear();
  const openings = [0,serviceOpening(index,pos,trip),diningOpening(index,pos,trip),shopOpening(index,pos,trip)];
  if (vent) {
    actor.player.pos = vent.p;
    actor.player.route = [];
    actor.player.facing = angle = vent.angle;
    motion.update(actor,time,undefined,vent.pose);
    drawDuct(ctx,vent,c=>paintRoom(vent.side,1,[0,0,0,0],vent,c),stage!(0,motion.bones,motion.yaw,ductAnchor(vent),true));
  } else if (trip) {
    const front = Math.max(trip.from,trip.to);
    const t = trip.elapsed/duration;
    const arriving = ease(Math.min(1,t/.32));
    const leaving = ease(Math.min(1,(1-t)/.32));
    paintRoom(front-1,front === index ? arriving : leaving,openings);
    const feet = position(trip);
    const behindDoor = front <= 2 ? feet.x+.5<origins[front].x : feet.y+.5<origins[front].y;
    if (behindDoor) player(front-1);
    const reveal = front === index ? 1-t : t;
    // Keep Ren visible as the kitchen wall passes in front of him.
    paintRoom(front,ease(Math.min(1,reveal/(front <= 2 ? .5 : .32))),openings);
    if (!behindDoor) player(front);
  } else paintRoom(index,1,openings);
  requestAnimationFrame(render);
}

function pickWalk(point:Cell):Cell|Exit {
  const u = (point.x - left) / scale, v = (point.y - top) / scale;
  const vent = hatch(index);
  if (vent) {
    if (plantFrame(index,Number(displaced))?.hit(u,v)) {
      return {...approach(area),to:index,movePlant:true,label:displaced ? 'Задвинуть' : 'Сдвинуть'};
    }
    const [x,y] = at(vent);
    if (displaced && Math.abs(u-x)+2*Math.abs(v-y)<=128) return vent;
  }
  const exit = area.exits.find(e => {
    if (index===0 && doorFaded) return false;
    if (sideDoor(e)) return hitsServiceDoor(area,e.to > index ? area.columns : 0,e.y,u,v);
    const [a, b] = marker(e);
    const elevation = b+(u-a)/2-v;
    return Math.abs(u-a)<128 && elevation >= -12 && elevation < (index===3 ? 465 : 122);
  });
  if (exit) return exit;
  const [a, b] = project(area, 0, 0);
  return { x: Math.floor((u - a) / 256 + (v - b) / 128), y: Math.floor((v - b) / 128 - (u - a) / 256) };
}

const icons = {
  safe:'M4 4h24v24H4z M8 9h3m-3 14h3M21 16a5 5 0 1 1-10 0 5 5 0 1 1 10 0M16 11v4m7-5v12',
  board:'M4 7l8-3 8 3 8-3v21l-8 3-8-3-8 3z M12 4v21m8-18v21M7 17l3-3 6 5 9-9',
  desk:'M3 5h26v18H3z M9 28h14m-7-5v5M8 11l4 3-4 3m7 0h7',
};

function furnitureMenu(id:Fixture) {
  const bounds=canvas.getBoundingClientRect();
  const [u,v]=focus(id);
  const active=furniture.current===id && !furniture.leaving;
  const atDesk=active && id==='desk' && furniture.progress===1;
  const stand=active && (id==='bunk'||id==='desk');
  const action=stand ? 'Встать' : active && id==='safe' ? 'Закрыть сейф' : use[id];
  const y=document.querySelector('header')!.getBoundingClientRect().bottom;
  const cell=actions[id].at;
  const nearby=!path.length && pos.x===cell.x && pos.y===cell.y;
  menu.open({x:bounds.x+left+u*scale,y:bounds.y+top+v*scale,scale},{
    frame:{x:bounds.x,y,width:bounds.width,height:bounds.bottom-y},
    avoid:Array.from(nav.children), quiet:stand,
    subject:{title:names[id],hint:hints[id],action,walkLabel:atDesk?'Почта':'Подойти',
      icon:stand || id==='bunk' ? undefined : icons[id]},
    resume:atDesk ? ()=>inspect('desk',quarters.interior) : nearby ? undefined : ()=>go(cell),
    toggle:()=>{
      if (active) go(pos);
      else go(cell,undefined,id);
    },
  });
}

function loadRunner() {
  return loadDuct().then(depth=>createStage([runner],undefined,384,depth,undefined,lifetime.signal));
}

async function prepareReturn() {
  lifetime.abort();
  lifetime=new AbortController();
  const [runnerStage]=await Promise.all([loadRunner(),reloadLift()]);
  stage=runnerStage;
  menu=createRenMenu(lifetime.signal);
}

export function restoreReturn(trip:ReturnTrip) {
  actor.player.quiet=trip.quiet;
  travel!.fromWarehouse(trip);
  resize();
  time+=1;
  travel!.frame(0);
  return ()=>{
    docking=false;
    previous=performance.now();
    travel!.undock();
    observer.observe(canvas);
    requestAnimationFrame(render);
  };
}

const direct=document.body.dataset.start==='technical';
export const hubReady=Promise.all([ready(), loadRunner(), quarters.interiorReady, lobby.interiorReady, shopReady, furnitureReady, liftReady, cabinReady, direct && loadLanding()]).then(([, drawModel]) => {
  stage = drawModel;
  if (direct) {
    enter(3,rooms[3].exits[1]);
    startTravel();
    travel!.suspend();
  } else if (document.body.dataset.start === 'dining') enter(2,diningStart);
  else enter(0);
  if (!direct) observer.observe(canvas);

  canvas.onpointerdown = e => {
    press = preview = undefined;
    if (trip || sliding || !e.isPrimary || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    const point = {x:e.offsetX,y:e.offsetY};
    if (travel) {
      press={id:e.pointerId,...point};
      travel.pick(point);
      return;
    }
    press = {id:e.pointerId,...point,command:silhouette.hit(point) ? renCommand(!!path.length) : undefined};
    if (!press.command) {
      if (index===0) press.fixture=fixtureAt((point.x-left)/scale,(point.y-top)/scale,furniture.slide);
      preview=press.fixture ? {...actions[press.fixture].at,label:names[press.fixture],to:index} : pickWalk(point);
    }
  };
  canvas.onpointercancel = canvas.onlostpointercapture = () => { press = preview = undefined; travel?.cancel(); };
  canvas.onpointermove = e => {
    if (press && Math.hypot(e.offsetX-press.x,e.offsetY-press.y)>=7) { press = preview = undefined; travel?.cancel(); }
  };
  canvas.onpointerup = e => {
    const down = press, target = preview;
    press = preview = undefined;
    if (!down || down.id !== e.pointerId || trip || Math.hypot(e.offsetX-down.x,e.offsetY-down.y)>=7) return;
    if (travel) { travel.cancel(); travel.pick(down,true); return; }
    if (down.command === 'stop') {
      if (path.length) {
        saved = {path,destination,pending};
        pending=undefined;
        path = [];
        destination = undefined;
        status.textContent = 'Путь сохранён · Коснись Рэна, чтобы продолжить';
      }
      return;
    }
    if (down.fixture || (down.command==='menu' && furniture.current)) {
      furnitureMenu(down.fixture ?? furniture.current!);
      return;
    }
    if (down.command === 'menu') {
      const anchor = silhouette.anchor(actor.player.quiet);
      const bounds = canvas.getBoundingClientRect();
      // The room title is decorative. Borrow its space before covering an exit.
      const y = document.querySelector('header')!.getBoundingClientRect().bottom;
      menu.open({...anchor,x:bounds.x+anchor.x,y:bounds.y+anchor.y},{
        frame:{x:bounds.x,y,width:bounds.width,height:bounds.bottom-y},
        avoid:Array.from(nav.children),
        quiet:actor.player.quiet,
        toggle:() => actor.player.toggleQuiet(),
        resume:saved ? resume : undefined,
      });
      return;
    }
    if (target) go(target,'to' in target ? target : undefined);
  };
  if (!direct) requestAnimationFrame(render);
}).catch(error => {
  console.error(error);
  status.textContent = 'Не удалось загрузить этаж. Обнови страницу.';
});
