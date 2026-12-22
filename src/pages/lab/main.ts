import { paintSkyline } from '../../shared/lib/skyline';
import { readFloor, storeFloor } from './session';
import { actionMarkers } from './markers';
import { FurnitureHold } from './hold';
import { Service } from './service';
import { servicePanel } from './service-ui';
import { kitchenAnchors } from './kitchen';
import { animations, makePreview, type Animation } from './preview';
import { Visit } from './guest';
import { Chef } from "./chef";
import { canvasOffset, centered, constrain, dimensions, project } from './camera';
import { attachLayers, showLayers, draw, hitsGuest, drawActor, positionOutside, drawWater, drawStove, drawAssembly, prepareAssembly, prepareKitchen, prepareDoor, ready, pick, delta } from './room';
import entry from '../../../art/komachi-room/entrance/entry.json';
import { stages, entrance, initial, names, size, rotate, conflict, points, type Item } from './layout';

const scene = document.getElementById('room')!;
const canvas = scene.querySelector('canvas')!;
attachLayers(scene);
const savedFloor = readFloor();
let level = savedFloor?.level ?? 0;
let room = stages[level];
const base = dimensions(stages[0]);
const bounds = dimensions(room);
canvas.width = bounds.width;
canvas.height = bounds.height;
const stage = document.querySelector('main')!;
const skyline = document.querySelector<HTMLCanvasElement>('#skyline')!;
new ResizeObserver(() => {
  const {clientWidth:w,clientHeight:h} = skyline;
  if (w && h) paintSkyline(skyline,w,h,Math.min(devicePixelRatio,2,Math.sqrt(1200000/(w*h))));
}).observe(skyline);
const doorway = document.querySelector<HTMLButtonElement>('#entrance')!;
const [tileWidth, tileHeight] = entry.tilePx;
doorway.style.width = entry.spriteSize[0] + 'px';
doorway.style.height = entry.spriteSize[1] + 'px';
doorway.style.setProperty('--slide', 'translate(' + entry.travel * tileWidth/2 + 'px,' + entry.travel * tileHeight/2 + 'px)');
function toggleEntrance() {
  const open = doorway.getAttribute('aria-expanded') !== 'true';
  doorway.setAttribute('aria-expanded', String(open));
  doorway.title = open ? 'Закрыть дверь' : 'Открыть дверь';
}
doorway.title = 'Открыть дверь';
doorway.onclick = toggleEntrance;
const status = document.querySelector('output')!;
const button = (id: string) => document.getElementById(id) as HTMLButtonElement;
const layers = { walls: true, furniture: true, grid: false };
const items = savedFloor?.items ?? [...initial];
const sink = items.findIndex(item => item.kind === 'sink');
const stove = items.findIndex(item => item.kind === 'stove');
const prep = items.findIndex(item => item.kind === 'prep');
const fridgeIndex = items.findIndex(item => item.kind === 'komachi');
let selected = -1;
let original: Item | undefined;
let loaded = false;
let chef = new Chef(items);
const visit = new Visit(items,room);
const visitors = [visit, new Visit(items,room,1)];
function seatStates() {
  return (preview ? [preview.visit] : visitors).map(v => v.seated ? v.state : '-').join(',');
}
let preview: ReturnType<typeof makePreview>;
const timeline = document.querySelector<HTMLInputElement>('#timeline')!;
const controls = document.querySelector<HTMLElement>('#animations')!;
const menu = controls.querySelector('select')!;
let saved: {paused:boolean; speed:number; zoom:number; x:number; y:number} | undefined;
const slider = doorway.querySelector<HTMLElement>('.slider')!;
const outside = new Image();
outside.id = 'outside';
outside.alt = '';
outside.hidden = true;
stage.append(outside);
function syncEntrance() {
  const guest = preview?.visit ?? service.walker;
  const person = layers.furniture && selected < 0 && guest?.frame;
  const hide = !person || person.y <= room.rows;
  if (outside.hidden !== hide) outside.hidden = hide;
  if (person && 'sprite' in person && !outside.hidden) positionOutside(outside,person,room,scene.style.transform);
  // Cut away the foreground where it would hide a diner in the small room.
  const behind = layers.furniture && selected < 0 && [person,...(preview ? [preview.visit] : visitors).map(v => v.seated)]
    .some(p => p && p.y < room.rows - .5 && Math.abs(p.x-p.y+room.rows-entrance(room).x-1) < 1.65);
  doorway.classList.toggle('cutaway',!!behind);
  if (!guest?.active && !doorway.disabled) return;
  if (doorway.disabled !== !!guest?.active) doorway.disabled = !!guest?.active;
  const shift = (guest?.door ?? 0) * entry.travel / 2;
  slider.style.transform = guest?.active ? 'translate('+shift*tileWidth+'px,'+shift*tileHeight+'px)' : '';
  if (doorway.getAttribute('aria-expanded') !== String(shift>0)) doorway.setAttribute('aria-expanded', String(shift>0));
  const title = guest?.active ? 'Автоматический вход' : 'Открыть дверь';
  if (doorway.title !== title) doorway.title = title;
}
let paintedGuest = '';
let paused = false, speed = 1;
const ctx = canvas.getContext('2d')!;
let paintedDoor = 0;
let paintedBowl = false;
function paint(full = false) {
  const guest = preview?.visit ?? service.walker;
  const editing = selected >= 0 || !layers.furniture;
  syncEntrance();
  const frame = (preview?.chef ?? chef).frame;
  const bowlOnTable = !!(!editing && (!preview || preview.chef) && frame.bowlOnTable);
  const bowlChanged = paintedBowl !== bowlOnTable;
  const door = editing || (preview && !preview.chef) ? 0 : frame.door;
  const state = seatStates();
  const guestChanged = paintedGuest !== state;
  if (full || door !== paintedDoor || guestChanged || bowlChanged) {
    const fridge = items[fridgeIndex];
    if (!editing) {
      prepareDoor(fridge);
      if (full) {
        prepareKitchen(items);
        prepareAssembly(items[prep]);
      }
    }
    ctx.save();
    if (!full) {
      // Repaint just the changed stations, including sprite overhang and shadows.
      ctx.beginPath();
      const patch = (item: Item, half: number, above:number, below:number) => {
        const [width,height] = size(item);
        const [u,v] = project(room,item.x+width/2,item.y+height/2);
        ctx.rect(Math.round(u)-half,Math.round(v)-above,half*2,above+below);
      };
      if (door !== paintedDoor) patch(fridge,300,540,160);
      if (bowlChanged) patch(items[prep],350,430,200);
      if (guestChanged) {
        const table = items.find(item=>item.kind==='table');
        if (table) patch(table,510,600,300);
      }
      ctx.clip();
    }
    draw(ctx, layers, items, selected, room, door, editing ? [] : preview ? [preview.visit] : visitors, bowlOnTable);
    ctx.restore();
    paintedDoor = door;
    paintedBowl = bowlOnTable;
    paintedGuest = state;
  }
  const showCook = !editing && (!preview || !!preview.chef);
  const walker = !editing && guest?.frame;
  showLayers([
    showCook && frame.wash ? drawWater(items,sink,frame.wash,room) : undefined,
    showCook && frame.boil ? drawStove(items,stove,frame.boil,room) : undefined,
    showCook && frame.prep ? drawAssembly(items,prep,frame.prep,room) : undefined,
    showCook ? drawActor(items,frame,room) : undefined,
    walker && outside.hidden ? drawActor(items,walker,room) : undefined,
  ]);
  if (button('pause').disabled !== editing) {
    button('pause').disabled = editing;
    button('speed').disabled = editing;
  }
  const action = button('action');
  action.classList.toggle('warn',!!chef.blocked && !preview && !editing);
  const simmering = !preview && chef.unattended && !chef.blocked;
  const label = editing ? 'Смена на паузе' : simmering ? (frame.wash ? 'Варка · Мойка' : 'Варка · Овощи') : frame.label;
  if (action.textContent !== label) action.textContent = label;
}
function setPaused(value: boolean) {
  paused = value;
  button('pause').textContent = paused ? 'Дальше' : 'Пауза';
}
button('pause').onclick = () => setPaused(!paused);
button('speed').onclick = () => {
  speed = speed === 1 ? 2 : speed === 2 ? .5 : 1;
  button('speed').textContent = speed + '×';
};
const ids = Object.keys(animations) as Animation[];
for (const id of ids) {
  menu.add(new Option(animations[id],id));
}
menu.disabled = true;
menu.onchange = () => play(menu.value as Animation);
timeline.oninput = () => {
  if (!preview) return;
  setPaused(true);
  preview.seek(timeline.valueAsNumber/1000);
  paint(true);
};
function play(id: Animation) {
  const clip = makePreview(items,room,id);
  if (!clip && id !== 'shift') return;
  preview = clip;
  menu.value = id;
  timeline.hidden = !clip;
  timeline.value = '0';
  button('action').hidden = !!clip;
  button('actor').textContent = clip ? (clip.chef ? 'Рэн' : 'Гость') : 'Рэн';
  if (clip) {
    saved ??= {paused,speed,zoom,x,y};
    setPaused(false);
    const frame = clip.chef?.frame;
    const person = clip.visit.seated ?? clip.visit.frame;
    const focus = frame ? {x:frame.x+.5,y:frame.y+.5} : person;
    if (focus) {
      const travel = id === 'arrival' || id === 'departure' || id === 'carry' || id === 'transport' || id === 'walk' || id === 'raw' || id === 'washed';
      const target = travel ? fitZoom() : clampZoom(Math.max(zoom,id === 'noodles' ? 3 : 2));
      const scale = baseScale()*target;
      const offset = canvasOffset(room,scale);
      const [u,v] = project(room,focus.x,focus.y,1.2);
      const center = travel ? centered(room,scale) : {x:-offset.left-u*scale,y:-offset.top-v*scale};
      view(target,center.x-x,center.y-y);
    }
  } else if (saved) {
    setPaused(saved.paused);
    speed = saved.speed;
    button('speed').textContent = speed+'×';
    view(saved.zoom,saved.x-x,saved.y-y);
    saved = undefined;
  }
  showEfficiency();
  paint(true);
}
function refreshClips() {
  ids.forEach((id,i) => {
    const unavailable = id !== 'shift' && !makePreview(items,room,id);
    menu.options[i].disabled = unavailable;
  });
  menu.disabled = false;
  play('shift');
}
const service = new Service();
const orders = servicePanel(service,showEfficiency,() => markers.update());
const markers = actionMarkers(stage,items,visitors,service,() => chef,orders.openOrders,orders.update);
const efficiency = document.getElementById('efficiency')!;
const estimate = document.getElementById('estimate')!;
const change = document.getElementById('change')!;
const secondsText = (n: number) => n.toFixed(1).replace('.',',') + ' с';
let currentDuration: number | undefined;

function showEfficiency() {
  orders.panel.inert = selected >= 0;
  orders.panel.hidden = !!preview || !layers.furniture;
  efficiency.hidden = !!preview || !layers.furniture;
  markers.update(selected < 0 && !preview && layers.furniture,true);
  if (efficiency.hidden) return;
  const editing = selected >= 0;
  const invalid = editing && conflict(items,selected,items[selected],room);
  const guest = editing ? new Visit(items,room) : visit;
  const warning = invalid || (!guest.active && !guest.seated && 'Нет места для гостя');
  const plan = warning ? {blocked:warning} : Chef.forecast(items,room,chef.cell);
  if (plan.seconds !== undefined) {
    plan.seconds /= service.rate;
    plan.walking /= service.rate;
  }
  if (!editing) {
    currentDuration = plan.seconds;
    orders.times.normal = plan.seconds;
    const prepared = Chef.forecast(items,room,chef.cell,true);
    orders.times.prepared = prepared.seconds === undefined ? undefined : prepared.seconds/service.rate;
    orders.update();
  }
  estimate.classList.toggle('warn',!!plan.blocked);
  change.hidden = true;
  if (plan.seconds === undefined) {
    estimate.textContent = plan.blocked;
    return;
  }
  estimate.textContent = secondsText(plan.seconds) + ' на мисо · ходьба ' + secondsText(plan.walking);
  if (editing && currentDuration !== undefined) {
    const delta = Math.round((plan.seconds - currentDuration)*10)/10;
    change.hidden = delta === 0;
    change.className = delta < 0 ? 'saving' : 'loss';
    change.textContent = 'На ' + secondsText(Math.abs(delta)) + (delta < 0 ? ' быстрее' : ' дольше');
  }
}
let previous = 0;
function animate(now: number) {
  requestAnimationFrame(animate);
  const dt = (now-previous)/1000;
  if (dt < .015) return;
  previous = now;
  if (paused || orders.dialog.open || document.hidden || selected >= 0 || !layers.furniture) return;
  const seconds = Math.min(dt,.1)*speed;
  if (preview) {
    preview.tick(seconds);
    timeline.valueAsNumber = Math.round(preview.progress*1000);
    paint();
    return;
  }
  const before = chef.frame;
  const walking = service.walker;
  service.tick(seconds,chef,...visitors);
  orders.update();
  const after = chef.frame;
  if (walking || service.walker || seatStates() !== paintedGuest || before.x !== after.x || before.y !== after.y || before.sprite !== after.sprite ||
      before.bowlOnTable !== after.bowlOnTable || before.serving !== after.serving || before.prep !== after.prep || before.boil !== after.boil || before.wash !== after.wash || before.door !== after.door || before.label !== after.label) paint();
}
function render() {
  const item = items[selected];
  controls.inert = !!item || !layers.furniture;
  timeline.disabled = !!item || !layers.furniture;
  doorway.hidden = !layers.walls || !!item;
  perimeter.hidden = !!item || !stages[level+1];
  button('tools').hidden = !!item;
  button('editor').hidden = !item;
  if (item) {
    const error = conflict(items,selected,item,room);
    const slots = points(items,selected,item,room);
    const blocked = slots.some(p => p.blocked);
    button('label').textContent = names[item.kind] + ' · ' + size(item).join('×') +
      (item.kind === 'stool' ? '' : ' · ' + item.angle + '°');
    const hint = button('hint');
    hint.textContent = error || (item.kind === 'table' ?
      (blocked ? '× Проверьте места и поворот стульев' : 'Г — места для гостей') :
      blocked ? '× Подход перекрыт' : item.kind === 'stool' || item.kind === 'chair' ?
      'Перетащите на свободную клетку' : 'Р — рабочая точка' + (item.kind === 'bar' ? ' · Г — гость' : ''));
    if (layers.grid && !error && !blocked) {
      const labels = kitchenAnchors(item).map(anchor => anchor.label);
      if (labels.length) hint.textContent = 'Р — повар · ◎ ' + labels.join(' · ');
    }
    hint.classList.toggle('warn', !!error || blocked);
    button('rotate').hidden = item.kind === 'stool';
    button('apply').disabled = !!error;
  }
  showEfficiency();
  paint(true);
}
function finish(save: boolean) {
  if (!original || (save && conflict(items,selected,items[selected],room))) return;
  if (!save) items[selected] = original;
  else if (items[selected] !== original) {
    if (preview) play('shift');
    storeFloor(level,items);
    chef = new Chef(items,chef.cell,room);
    visitors.forEach(v => v.replan(items,room));
    refreshClips();
  }
  original = undefined;
  selected = -1;
  drag = undefined;
  render();
}
button('rotate').onclick = () => {
  if (selected < 0 || items[selected].kind === 'stool') return;
  items[selected] = rotate(items[selected]);
  render();
};
button('apply').onclick = () => finish(true);
button('cancel').onclick = () => finish(false);
window.onkeydown = e => {
  if (selected < 0 || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyR') button('rotate').click();
  if (e.key === 'Escape') finish(false);
  if (e.key === "Enter" && (e.target === button("rotate") || !(e.target instanceof HTMLButtonElement))) {
    e.preventDefault();
    finish(true);
  }
};
ready.then(() => {
  render();
  refreshClips();
  loaded = true;
  updateFloorSize();
  fitRoom();
  requestAnimationFrame(animate);
  status.remove();
  for (const id of ['walls', 'furniture', 'grid'] as const) {
    button(id).onclick = () => {
      layers[id] = !layers[id];
      render();
      button(id).setAttribute('aria-pressed', String(layers[id]));
    };
  }
}).catch(error => {
  status.textContent = 'Не удалось собрать комнату';
  console.error(error);
});
const defaultZoom = 1.25;
let zoom = defaultZoom, x = 0, y = 0;
// Keep cell size independent of the current expansion level.
function baseScale() {
  return 1.15 * Math.min(stage.clientWidth/base.width,stage.clientHeight/base.height);
}
function fitZoom() {
  return Math.min(stage.clientWidth/canvas.width,stage.clientHeight/canvas.height)/baseScale();
}
function clampZoom(scale: number) {
  return Math.min(4,Math.max(fitZoom(),scale));
}
const perimeter = document.getElementById('perimeter')!;
const tapes = perimeter.querySelectorAll<HTMLElement>('.tape');
const locks = perimeter.querySelectorAll<HTMLButtonElement>('.lock');

function placePerimeter(left: number, top: number, scale: number) {
  const {x} = entrance(room);
  const [u,v] = project(room, x + entry.span / 2, room.rows);
  const dx = left + (u - entry.wallAnchor[0]) * scale;
  const dy = top + (v - entry.wallAnchor[1]) * scale;
  doorway.style.transform = `translate(${dx}px,${dy}px) scale(${scale})`;
  const next = stages[level+1];
  if (!next) return;
  const {columns,rows} = room;
  const corners = [project(room,0,rows),project(room,columns,rows),project(room,columns,0)];
  tapes.forEach((tape,i) => {
    const [u,v] = corners[i], [endU,endV] = corners[i+1];
    const length = (endU-u)*scale;
    const rise = (endV-v)*scale;
    const startX = left+u*scale, startY = top+(v-66)*scale;
    if (i === 0) {
      const start = x / columns * 100;
      const end = (x + entry.span) / columns * 100;
      tape.style.maskImage = `linear-gradient(to right, black ${start}%, transparent ${start}%, transparent ${end}%, black ${end}%)`;
    }
    tape.style.width = length+'px';
    tape.style.transform = `translate(${startX}px,${startY}px) skewY(${Math.atan2(rise,length)}rad)`;
    const lockPosition = i === 0 ? Math.min(.5, (x - 1.5) / columns) : .5;
    locks[i].style.transform = `translate(${startX+length*lockPosition}px,${startY+rise*lockPosition}px) translate(-50%,-50%)`;
    locks[i].title = 'Расширить до '+next.columns+'×'+next.rows;
    locks[i].setAttribute('aria-label',locks[i].title);
  });
}
function view(scale: number, dx = 0, dy = 0) {
  zoom = clampZoom(scale);
  const w = stage.clientWidth, h = stage.clientHeight;
  const fit = baseScale()*zoom;
  ({x,y} = constrain(level,fit,w,h,x+dx,y+dy));
  const offset = canvasOffset(room,fit);
  const left = w/2+x+offset.left, top = h/2+y+offset.top;
  scene.style.transform = `translate(${left}px,${top}px) scale(${fit})`;
  placePerimeter(left,top,fit);
  markers.position(room,left,top,fit);
  if (!outside.hidden) syncEntrance();
  button('reset').textContent = Math.round(zoom * 100) + '%';
  button('reset').title = Math.abs(zoom-fitZoom())<.001 ? `Вернуть ${defaultZoom * 100}%` : 'Показать всю комнату';
}
function fitRoom() {
  const fit = fitZoom();
  const center = centered(room,baseScale()*fit);
  view(fit,center.x-x,center.y-y);
}
button('plus').onclick = () => view(zoom < 1 ? Math.min(1,zoom*1.25) : zoom*1.25);
button('minus').onclick = () => view(zoom > 1 ? Math.max(1,zoom/1.25) : zoom/1.25);
button('reset').onclick = () => {
  const full = Math.abs(zoom-fitZoom()) >= .001;
  const target = full ? centered(room,baseScale()*fitZoom()) : {x:0,y:0};
  view(full ? fitZoom() : defaultZoom,target.x-x,target.y-y);
};
locks.forEach(lock => lock.onclick = () => button('expand').click());
function updateFloorSize() {
  const next = stages[level+1];
  button('size').textContent = room.columns + ' × ' + room.rows;
  canvas.setAttribute('aria-label', 'Лапшичная KOMACHI, ' + room.columns + ' на ' + room.rows + ' клеток');
  button('expand').textContent = next ? 'Расширить до ' + next.columns + '×' + next.rows : 'Максимальный размер';
  button('expand').disabled = !next;
}
button('expand').onclick = () => {
  if (selected >= 0 || !stages[level+1]) return;
  if (preview) play('shift');
  const wasFitted = Math.abs(zoom-fitZoom())<.001;
  room = stages[++level];
  items.push(...room.additions);
  const bounds = dimensions(room);
  canvas.width = bounds.width;
  canvas.height = bounds.height;
  chef.expand(room);
  visitors.forEach(v => v.replan(items,room));
  refreshClips();
  storeFloor(level,items);
  updateFloorSize();
  render();
  if(wasFitted) fitRoom();
  else view(zoom);
};
new ResizeObserver(() => view(zoom)).observe(stage);
const hold = new FurnitureHold();
let tap: (() => void) | undefined;
let pressedPin: HTMLButtonElement | undefined;
function cancelTransfer() {
  hold.cancel();
  pressedPin = undefined;
  tap = undefined;
  if (!drag) return;
  items[selected] = drag.item;
  drag = undefined;
  render();
}
window.addEventListener('blur',() => {
  pointers.clear();
  cancelTransfer();
});
stage.oncontextmenu = e => e.preventDefault();
stage.onwheel = e => {
  e.preventDefault();
  cancelTransfer();
  const next = clampZoom(zoom * Math.exp(-e.deltaY * .002));
  const rect = stage.getBoundingClientRect();
  view(next, (e.clientX-rect.left-rect.width/2-x)*(1-next/zoom),
    (e.clientY-rect.top-rect.height/2-y)*(1-next/zoom));
};
const pointers = new Map<number, PointerEvent>();
let drag: {start: PointerEvent; item: Item; scale: number} | undefined;
stage.onpointerdown = e => {
  if (!loaded || e.button !== 0) return;
  if (!pointers.size && e.target instanceof Element && e.target.closest(".lock, #entrance")) return;
  const pin = e.target instanceof Element && e.target.closest<HTMLButtonElement>('.action-pin');
  // Leave taps to the native button click. A swipe transfers capture to the camera.
  if (!pointers.size && pin) pressedPin = pin;
  else if (pressedPin) {
    for (const id of pointers.keys()) stage.setPointerCapture(id);
    pressedPin = undefined;
  }
  (pressedPin ?? stage).setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, e);
  if (pointers.size > 1) {
    cancelTransfer();
    return;
  }
  if (!layers.furniture) return;
  if (pressedPin) return;
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width/canvas.width, rect.height/canvas.height);
  const u = (e.clientX-rect.left-rect.width/2)/scale + canvas.width/2;
  const v = (e.clientY-rect.top-rect.height/2)/scale + canvas.height/2;
  const hit = pick(items,selected,u,v,room);
  if (selected < 0 && !preview) {
    const diner = visitors.find(person => hitsGuest(person,room,u,v));
    if (diner) tap = () => service.selectGuest(diner);
    else if (hit === stove) tap = () => service.startBoil(chef);
    else if (items[hit]?.kind === 'till') tap = orders.openOrders;
  }
  if ((hit < 0 && !tap) || (selected >= 0 && selected !== hit)) return;
  if (selected >= 0) {
    drag = {start:e,item:items[hit],scale};
    return;
  }
  hold.start(e.clientX,e.clientY,() => {
    tap = undefined;
    if (hit < 0) return;
    selected = hit;
    original = items[hit];
    drag = {start:e,item:original,scale};
    render();
  });
};
function release(e: PointerEvent) {
  const start = pointers.get(e.pointerId);
  if (!start) return;
  pointers.delete(e.pointerId);
  pressedPin = undefined;
  hold.cancel();
  if (tap && e.type === 'pointerup' && Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY) <= 8) {
    tap();
    orders.update();
  }
  tap = undefined;
  if (drag && (e.type !== 'pointerup' || conflict(items,selected,items[selected],room))) {
    items[selected] = drag.item;
    render();
  }
  drag = undefined;
}
stage.onpointerup = stage.onpointercancel = release;
stage.onlostpointercapture = e => {
  // Moving capture from a marker to the stage is not the end of the gesture.
  if (!stage.hasPointerCapture(e.pointerId)) release(e);
};
stage.onpointermove = e => {
  const prev = pointers.get(e.pointerId);
  if (!prev) return;
  if (pressedPin) {
    if (Math.hypot(e.clientX-prev.clientX,e.clientY-prev.clientY) <= 8) return;
    pressedPin = undefined;
    stage.setPointerCapture(e.pointerId);
  }
  if (hold.move(e.clientX,e.clientY)) return;
  tap = undefined;
  pointers.set(e.pointerId, e);
  const other = [...pointers.values()].find(p => p.pointerId !== e.pointerId);
  if (other) {
    const distance = (p: PointerEvent) => Math.hypot(p.clientX-other.clientX, p.clientY-other.clientY);
    view(zoom * distance(e) / Math.max(1, distance(prev)),
      (e.clientX-prev.clientX)/2, (e.clientY-prev.clientY)/2);
  } else if (drag) {
    const {start,item,scale} = drag;
    const d = delta((e.clientX-start.clientX)/scale,(e.clientY-start.clientY)/scale);
    const next = {...items[selected], x:item.x+d.x, y:item.y+d.y};
    if (next.x !== items[selected].x || next.y !== items[selected].y) {
      items[selected] = next;
      render();
    }
  } else view(zoom, e.clientX-prev.clientX, e.clientY-prev.clientY);
};
