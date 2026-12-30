import { firstJob } from '../lab/komachi.json';
import { FirstJob, speakerAt } from './first-job';
import { createDialogue } from './dialogue';
import { createHubRen } from './hub-ren';
import type { ReturnTrip } from '../shift/runtime';
import hubCss from './style.css?inline';
import { journey } from './journey';
import { liftReady, cabinReady, releaseLift, reloadLift, loadLanding } from './lift-view';
import { arrive } from './arrival';
import { createFixtureActions } from './fixture-actions';
import { bindHubInput } from './hub-input';
import { furnitureReady } from './furniture-view';
import { inspect } from './inspect';
import { RoomPassage } from './passage';
import { createExitControls } from './exit-controls';
import { quarters, suspendRooms } from './render/backdrops';
import { createHubScene } from './render/scene';
import { createRenMenu } from '../../shared/ren/menu';
import { shopReady } from './shop-door';
import { paintSkyline } from '../../shared/lib/skyline';
import { ready } from '../lab/room';
import { chef } from '../lab/main';
import { Diners } from '../lab/komachi';
import type { Cell } from '../lab/path';
import { HubWalk } from './hub-walk';
import { hubEntry, rooms, spawn, type Exit } from './route';
import { lobby } from './interior';
import { camera, offsets, HubCamera } from './transit';

const hubStyle=document.createElement('style');
hubStyle.id='hub-style';
hubStyle.textContent=hubCss;
document.head.append(hubStyle);
let lifetime=new AbortController();
const observer=new ResizeObserver(resize);
let travel:ReturnType<typeof journey>|undefined;
let docking=false;
const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
let passage: RoomPassage | undefined;
let displaced = false;

let cancelTap: (() => void) | undefined;
const nav = document.querySelector('nav')!;
const status = document.querySelector('output')!;
const launch = document.querySelector('footer button') as HTMLButtonElement;
let quiet = false;
const [,kitchen,hall] = rooms;
const diners = new Diners(new URLSearchParams(location.search).get('service'),firstJob.seat);
const job=new FirstJob();
const dialogue=createDialogue(canvas,job,()=>diners.customer?.takeCase());
function speaker() {
  const seat=diners.customer?.seated;
  if (passage || travel || docking || (area!==kitchen && area!==hall)) return;
  return speakerAt(index,chef.frame,seat);
}
let index = 0, area = rooms[0];
let movement: HubWalk;
const ren = createHubRen({
  walk: () => movement,
  blocked: () => !!passage || !!travel || docking,
  quiet: () => quiet,
  toggle: () => { quiet = !quiet; },
  leave() { menu.close(); fixtures.leave(); },
  status: text => { status.textContent = text; },
});
const fixtures = createFixtureActions({
  go: (to, goal) => goal ? ren.interact({ to, goal }) : ren.move(to),
  inspect: id => inspect(id, quarters.interior),
  status: text => { status.textContent = text; },
  mail: visible => { launch.hidden = !visible; },
});
launch.textContent = 'Читать почту';
launch.onclick = fixtures.readMail;
let preview: Cell | Exit | undefined;
let selecting = false;
let menu = createRenMenu(lifetime.signal);
let scale = 1, left = 0, top = 0, time = 0, previous = 0, angle = Math.PI / 2;

const lens = new HubCamera();
const recenter = document.createElement('button');
recenter.className = 'recenter';
recenter.textContent = 'Вернуть кадр';
recenter.hidden = true;
recenter.onclick = () => { cancelTap?.(); lens.scale(1); layoutControls(); };
canvas.after(recenter);
const scene = createHubScene(canvas, {
  furniture: fixtures.state,
  get cook() { return chef.frame; },
  get movement() { return movement; },
  get index() { return index; },
  get trip() { return passage?.trip; },
  get planter() { return passage?.planter ?? Number(displaced); },
  get preview() { return preview; },
  get selecting() { return selecting; },
  get quiet() { return quiet; },
  get carrying() { return job.carrying; },
  get angle() { return angle; },
  get time() { return time; },
  get scale() { return scale; },
  get left() { return left; },
  get top() { return top; },
}, diners, lens);
const controls = createExitControls(nav, exit => ren.interact({ to: exit, goal: exit }));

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
  lens.resize(index,w,h);
  const view = lens.apply(camera(index,undefined,w,h));
  scale = view.scale;
  left = w/2 + (offsets[index].x-view.x)*scale;
  top = (h-42)/2 + (offsets[index].y-view.y)*scale;
  controls.layout({ left, top, scale });
  recenter.hidden = !lens.manual || !!passage || !!travel;
}

function enter(next: number, start?: Cell, revealed=false) {
  cancelTap?.();
  displaced = revealed;
  preview = undefined;
  menu.close();
  if (index !== next) lens.scale(1);
  index = next;
  area = rooms[index];
  movement = new HubWalk(area, start ?? spawn, displaced);
  passage = undefined;
  controls.show(index);
  canvas.classList.remove('travelling');
  document.querySelector('h1')!.textContent = area.title;
  document.querySelector('small')!.textContent = index === 3 ? 'MEGATOWER' : 'KOMACHI';
  launch.hidden = true;
  status.textContent = index===0 ? 'Коснись предмета, чтобы выбрать действие' : 'Пол — идти · Рэн — меню или остановка';
  if (!travel) layoutControls();
}

function move(dt: number) {
  if (fixtures.advance(dt)) return;
  if (passage) {
    const entry = passage.advance(dt);
    if (entry) {
      const movedPlant = !passage.trip;
      enter(entry.index, entry.start, entry.revealed);
      if (movedPlant) status.textContent = displaced ? 'Люк открыт' : 'Кашпо на месте';
    }
    return;
  }
  const moving = movement.moving;
  const goal = movement.advance(dt, quiet);
  if (moving) angle = movement.angle;
  if (!goal) return;
  if (goal === 'floor') {
    if (moving) status.textContent = 'Коснись пола, чтобы идти, или выбери выход';
    return;
  }
  if (goal==='cook' || goal==='customer') {
    const person=speaker();
    if (person?.who===goal) {
      angle=person.angle;
      menu.close();
      status.textContent='Коснись пола, чтобы идти';
      dialogue.talk(person,{left,top,scale});
    }
    return;
  }
  if (typeof goal === 'string') {
    angle = fixtures.start(goal);
    menu.close();
    return;
  }
  beginExit(goal);
}

function beginExit(goal: Exit) {
  recenter.hidden = true;
  passage = RoomPassage.begin(index, goal, movement.pos, displaced);
  if (!passage) {
    angle = Math.PI;
    lens.scale(1);
    startTravel();
    return;
  }
  angle = passage.angle;
  cancelTap?.();
  preview = undefined;
  nav.hidden = true;
  if (!passage.trip) {
    status.textContent = displaced ? 'Возвращаем кашпо' : 'Сдвигаем кашпо';
    return;
  }
  if (passage.trip.duct) {
    document.querySelector('h1')!.textContent = 'Вентиляция';
    status.textContent = 'Вентиляционный ход';
    document.querySelector('small')!.textContent = 'MEGATOWER';
  }
  canvas.classList.add('travelling');
}

function startTravel() {
  menu.close();
  cancelTap?.();
  preview = undefined;
  quiet = false;
  let reload: ReturnType<typeof suspendRooms> | undefined;
  travel=journey(canvas,nav,status,{
    suspend() { reload = suspendRooms(); },
    async resume() {
      await reload?.();
      reload = undefined;
    },
    home(){
      travel=undefined;
      nav.classList.remove('lift-controls');
      angle=0;
      enter(3,movement.pos,displaced);
    },
    runner: scene.runner,
    lobby: scene.lobby,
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
      scene.release();
      canvas.width=0;
    }
  });
}

function render(now: number) {
  const dt = Math.max(0,Math.min(.08,(now-previous)/1000));
  previous = now;
  if (!selecting && !travel?.selecting) time += dt;
  if (!travel && !selecting) move(dt);
  if (travel) {
    dialogue.marker.hidden=true;
    travel.frame(dt);
    if (!docking) requestAnimationFrame(render);
    return;
  }
  const trip = passage?.trip;
  if (!selecting && (area === hall || area === kitchen || trip)) {
    if (area!==kitchen || (!dialogue.open && !menu.layout)) chef.tick(dt);
    diners.tick(dt,area===hall && dialogue.open);
  }
  angle = scene.draw();
  dialogue.update(selecting ? undefined : speaker(),{left,top,scale});
  requestAnimationFrame(render);
}

function bindInput() {
  cancelTap = bindHubInput(canvas, nav, {
    camera: {
      enabled: () => !passage && !travel && !docking && !dialogue.open,
      zoom: () => lens.zoom,
      pan(dx,dy) { menu.close(); lens.pan(dx,dy); layoutControls(); },
      scale(z,from,to) { menu.close(); lens.scale(z,from,to); layoutControls(); },
    },
    view: () => ({ index, displaced, doorFaded: scene.doorFaded, left, top, scale }),
    blocked: () => !!passage || docking,
    travel: () => travel,
    walk: () => movement,
    silhouette: scene.silhouette, fixtures, menu, ren, speaker, speech:dialogue.marker,
    preview: (target, held = false) => { preview = target; selecting = held; },
  }, lifetime.signal);
}

async function prepareReturn() {
  lifetime.abort();
  lifetime=new AbortController();
  await Promise.all([scene.load(lifetime.signal), reloadLift()]);
  menu=createRenMenu(lifetime.signal);
  bindInput();
}

export function restoreReturn(trip:ReturnTrip) {
  job.returned(trip.carrying);
  dialogue.refresh();
  quiet = trip.quiet;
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

function startHome() {
  enter(entry.index,entry.point);
  fixtures.wake();
  previous=performance.now();
  resize();
  scene.draw();
  bindInput();
  observer.observe(canvas);
  requestAnimationFrame(render);
}

const entry=hubEntry(document.body.dataset.start);
const direct=document.body.dataset.start==='technical';
export const hubReady=Promise.all([ready(), scene.load(lifetime.signal), quarters.interiorReady, lobby.interiorReady, shopReady, furnitureReady, liftReady, cabinReady, direct && loadLanding()]).then(() => {
  if (direct) {
    enter(entry.index,entry.point);
    startTravel();
    travel!.suspend();
    bindInput();
  } else if (document.body.dataset.start==='menu') {
    return { start:startHome };
  } else startHome();
}).catch(error => {
  if (direct || document.body.dataset.start==='menu') throw error;
  console.error(error);
  status.textContent = 'Не удалось загрузить этаж. Обнови страницу.';
});
