import type { ReturnTrip } from '../shift/runtime';
import hubCss from './style.css?inline';
import { journey } from './journey';
import { liftReady, cabinReady, releaseLift, reloadLift, loadLanding } from './lift-view';
import { arrive } from './arrival';
import type { Fixture } from './furnishings';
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
import { Diners, diningStart } from '../lab/komachi';
import type { Cell } from '../lab/path';
import { HubWalk } from './hub-walk';
import { rooms, spawn, type Exit } from './route';
import { lobby } from './interior';
import { camera, offsets } from './transit';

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
const diners = new Diners(new URLSearchParams(location.search).get('service'));
let index = 0, area = rooms[0];
let movement: HubWalk;
const fixtures = createFixtureActions({
  go,
  inspect: id => inspect(id, quarters.interior),
  status: text => { status.textContent = text; },
  mail: visible => { launch.hidden = !visible; },
});
launch.textContent = 'Читать почту';
launch.onclick = fixtures.readMail;
let preview: Cell | Exit | undefined;
let menu = createRenMenu(lifetime.signal);
let scale = 1, left = 0, top = 0, time = 0, previous = 0, angle = Math.PI / 2;

const scene = createHubScene(canvas, {
  furniture: fixtures.state,
  get cook() { return chef.frame; },
  get movement() { return movement; },
  get index() { return index; },
  get trip() { return passage?.trip; },
  get planter() { return passage?.planter ?? Number(displaced); },
  get preview() { return preview; },
  get quiet() { return quiet; },
  get angle() { return angle; },
  get time() { return time; },
  get scale() { return scale; },
  get left() { return left; },
  get top() { return top; },
}, diners);
const controls = createExitControls(nav, exit => { preview = exit; }, exit => go(exit, exit));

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
  controls.layout({ w, h, left, top, scale });
}

function enter(next: number, start?: Cell, revealed=false) {
  cancelTap?.();
  displaced = revealed;
  preview = undefined;
  menu.close();
  index = next;
  area = rooms[index];
  movement = new HubWalk(area, start ?? spawn, displaced);
  passage = undefined;
  controls.show(index, displaced);
  canvas.classList.remove('travelling');
  document.querySelector('h1')!.textContent = area.title;
  document.querySelector('small')!.textContent = index === 3 ? 'MEGATOWER' : 'KOMACHI';
  launch.hidden = true;
  status.textContent = index===0 ? 'Коснись предмета, чтобы выбрать действие' : 'Пол — идти · Рэн — меню или остановка';
  if (!travel) layoutControls();
}

function go(target: Cell, goal?: Exit | Fixture) {
  if (!movement.go(target, goal)) return;
  menu.close();
  fixtures.leave();
  showDestination();
}

function showDestination() {
  const exit = movement.exit;
  status.textContent = exit ? 'Идём · ' + exit.label
    : movement.moving ? 'Коснись Рэна, чтобы остановиться' : 'Коснись Рэна, чтобы открыть меню';
}

function resume() {
  if (!movement.paused || passage) return;
  if (movement.resume()) showDestination();
  else status.textContent = 'Проход закрыт · Выбери другой путь';
}

function move(dt: number) {
  if (fixtures.advance(dt)) return;
  if (passage) {
    const entry = passage.advance(dt);
    if (entry) {
      const movedPlant = !passage.trip;
      enter(entry.index, entry.start, entry.revealed);
      if (movedPlant) status.textContent = displaced ? 'Коснись люка, чтобы спуститься' : 'Кашпо на месте';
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
  if (typeof goal === 'string') {
    angle = fixtures.start(goal);
    menu.close();
    return;
  }
  beginExit(goal);
}

function beginExit(goal: Exit) {
  passage = RoomPassage.begin(index, goal, movement.pos, displaced);
  if (!passage) {
    angle = Math.PI;
    startTravel();
    return;
  }
  angle = passage.angle;
  cancelTap?.();
  preview = undefined;
  nav.hidden = true;
  if (!passage.trip) {
    status.textContent = 'Сдвигаем кашпо';
    return;
  }
  if (passage.trip.duct) {
    document.querySelector('h1')!.textContent = 'Вентиляция';
    status.textContent = 'По лазу · ' + rooms[passage.trip.to].title;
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
  const dt = Math.min(.08,(now-previous)/1000);
  previous = now;
  time += dt;
  if (!travel) move(dt);
  if (travel) {
    travel.frame(dt);
    if (!docking) requestAnimationFrame(render);
    return;
  }
  const trip = passage?.trip;
  if (area === hall || area === kitchen || trip) {
    chef.tick(dt);
    diners.tick(dt);
  }
  angle = scene.draw();
  requestAnimationFrame(render);
}

function bindInput() {
  cancelTap = bindHubInput(canvas, nav, {
    view: () => ({ index, displaced, doorFaded: scene.doorFaded, left, top, scale }),
    blocked: () => !!passage || docking,
    travel: () => travel,
    walk: () => movement,
    silhouette: scene.silhouette, fixtures, menu, go, resume,
    preview: target => { preview = target; },
    stop() {
      if (movement.stop()) status.textContent = 'Путь сохранён · Коснись Рэна, чтобы продолжить';
    },
    quiet: () => quiet,
    toggle: () => { quiet = !quiet; },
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

const direct=document.body.dataset.start==='technical';
export const hubReady=Promise.all([ready(), scene.load(lifetime.signal), quarters.interiorReady, lobby.interiorReady, shopReady, furnitureReady, liftReady, cabinReady, direct && loadLanding()]).then(() => {
  if (direct) {
    enter(3,rooms[3].exits[1]);
    startTravel();
    travel!.suspend();
  } else if (document.body.dataset.start === 'dining') enter(2,diningStart);
  else enter(0);
  if (!direct) observer.observe(canvas);

  bindInput();
  if (!direct) requestAnimationFrame(render);
}).catch(error => {
  console.error(error);
  status.textContent = 'Не удалось загрузить этаж. Обнови страницу.';
});
