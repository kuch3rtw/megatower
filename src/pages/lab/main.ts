import { kitchenAnchors } from './kitchen';
import { Guest, guestPlace } from './guest';
import { Chef } from "./chef";
import { canvasOffset, centered, constrain, dimensions, project } from './camera';
import { draw, drawChef, drawWater, drawStove, drawAssembly, prepareAssembly, prepareStove, prepareDoor, ready, pick, delta } from './room';
import { stages, initial, names, size, rotate, conflict, points, type Item } from './layout';

const canvas = document.querySelector('canvas')!;
let level = 0;
let room = stages[level];
const base = dimensions(room);
canvas.width = base.width;
canvas.height = base.height;
const stage = document.querySelector('main')!;
const status = document.querySelector('output')!;
const button = (id: string) => document.getElementById(id) as HTMLButtonElement;
const layers = { walls: true, furniture: true, grid: false };
const items = [...initial];
const sink = items.findIndex(item => item.kind === 'sink');
const stove = items.findIndex(item => item.kind === 'stove');
const prep = items.findIndex(item => item.kind === 'prep');
const fridgeIndex = items.findIndex(item => item.kind === 'komachi');
let selected = -1;
let original: Item | undefined;
let loaded = false;
let chef = new Chef(items);
let guest = new Guest();
let paintedGuest = guest.state;
let paused = false, speed = 1;
const background = document.createElement('canvas');
background.width = canvas.width;
background.height = canvas.height;
const screen = canvas.getContext('2d')!;
let previousActor: ReturnType<typeof drawChef> | undefined;
let previousEffect: ReturnType<typeof drawWater>;
let paintedDoor = 0;
function paint(full = false) {
  const editing = selected >= 0 || !layers.furniture;
  const frame = chef.frame;
  const door = editing ? 0 : frame.door;
  const guestChanged = paintedGuest !== guest.state;
  if (full || door !== paintedDoor || guestChanged) {
    const ctx = background.getContext('2d')!;
    const fridge = items[fridgeIndex];
    if (!editing) {
      prepareDoor(fridge);
      if (full) {
        prepareStove(items[stove]);
        prepareAssembly(items[prep]);
      }
    }
    const place = guestChanged && guestPlace(items, room);
    const [u,v] = place ? project(room, place.x, place.y) : project(room, fridge.x + .5, fridge.y + .5);
    if (guestChanged && door !== paintedDoor) full = true;
    // Include the extended door, contact shadow and overlapping furniture.
    const left = Math.round(u) - 300, top = Math.round(v) - 540;
    ctx.save();
    if (!full) {
      ctx.beginPath();
      ctx.rect(left, top, 600, 700);
      ctx.clip();
    }
    draw(ctx, layers, items, selected, room, door, guest.state);
    ctx.restore();
    if (!full) {
      screen.clearRect(left, top, 600, 700);
      screen.drawImage(background, left, top, 600, 700, left, top, 600, 700);
    }
    paintedDoor = door;
    paintedGuest = guest.state;
  }
  // Restore the old sprite bounds before drawing the next frame.
  if (full || previousActor) {
    const [left,top,w,h] = full ? [0,0,canvas.width,canvas.height] : previousActor!;
    screen.clearRect(left,top,w,h);
    screen.drawImage(background,left,top,w,h,left,top,w,h);
  }
  if (!full && previousEffect) {
    const [left,top,w,h] = previousEffect;
    screen.clearRect(left,top,w,h);
    screen.drawImage(background,left,top,w,h,left,top,w,h);
  }
  previousEffect = undefined;
  if (!editing && frame.wash) previousEffect = drawWater(screen, items, sink, frame.wash, room);
  if (!editing && frame.boil) previousEffect = drawStove(screen, items, stove, frame.boil, room);
  if (!editing && frame.prep) previousEffect = drawAssembly(screen, items, prep, frame.prep, room);
  button('pause').disabled = editing;
  button('speed').disabled = editing;
  const action = button('action');
  action.classList.toggle('warn',!!chef.blocked && !editing);
  const label = editing ? 'Смена на паузе' : frame.label;
  if (action.textContent !== label) action.textContent = label;
  previousActor = editing ? undefined : drawChef(screen,items,frame,room);
}
button('pause').onclick = () => {
  paused = !paused;
  button('pause').textContent = paused ? 'Дальше' : 'Пауза';
};
button('speed').onclick = () => {
  speed = speed === 1 ? 2 : speed === 2 ? .5 : 1;
  button('speed').textContent = speed + '×';
};
let previous = 0;
function animate(now: number) {
  requestAnimationFrame(animate);
  const dt = (now-previous)/1000;
  if (dt < 1/30) return;
  previous = now;
  if (paused || selected >= 0 || !layers.furniture || chef.blocked) return;
  const before = chef.frame;
  const servings = chef.servings;
  const seconds = Math.min(dt,.1)*speed;
  chef.tick(seconds);
  guest.tick(seconds);
  if (chef.servings !== servings && guestPlace(items, room)) guest.serve();
  const after = chef.frame;
  if (guest.state !== paintedGuest || before.x !== after.x || before.y !== after.y || before.sprite !== after.sprite ||
      before.serving !== after.serving || before.prep !== after.prep || before.boil !== after.boil || before.wash !== after.wash || before.door !== after.door || before.label !== after.label) paint();
}
function render() {
  const item = items[selected];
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
  paint(true);
}
function finish(save: boolean) {
  if (!original || (save && conflict(items,selected,items[selected],room))) return;
  if (!save) items[selected] = original;
  else if (items[selected] !== original) {
    chef = new Chef(items,chef.cell,room);
    if (!guestPlace(items, room)) guest = new Guest();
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
  loaded = true;
  button('expand').disabled = false;
  view(1);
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
let zoom = 1, x = 0, y = 0;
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
  const next = stages[level+1];
  if (!next) return;
  const {columns,rows} = room;
  const corners = [project(room,0,rows),project(room,columns,rows),project(room,columns,0)];
  tapes.forEach((tape,i) => {
    const [u,v] = corners[i], [endU,endV] = corners[i+1];
    const length = (endU-u)*scale;
    const rise = (endV-v)*scale;
    const startX = left+u*scale, startY = top+(v-66)*scale;
    tape.style.width = length+'px';
    tape.style.transform = `translate(${startX}px,${startY}px) skewY(${Math.atan2(rise,length)}rad)`;
    locks[i].style.transform = `translate(${startX+length/2}px,${startY+rise/2}px) translate(-50%,-50%)`;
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
  canvas.style.transform = `translate(${left}px,${top}px) scale(${fit})`;
  placePerimeter(left,top,fit);
  button('reset').textContent = Math.round(zoom * 100) + '%';
  button('reset').title = Math.abs(zoom-fitZoom())<.001 ? 'Вернуть 100%' : 'Показать всю комнату';
}
button('plus').onclick = () => view(zoom < 1 ? Math.min(1,zoom*1.25) : zoom*1.25);
button('minus').onclick = () => view(zoom > 1 ? Math.max(1,zoom/1.25) : zoom/1.25);
button('reset').onclick = () => {
  const full = Math.abs(zoom-fitZoom()) >= .001;
  const target = full ? centered(room,baseScale()*fitZoom()) : {x:0,y:0};
  view(full ? fitZoom() : 1,target.x-x,target.y-y);
};
locks.forEach(lock => lock.onclick = () => button('expand').click());
button('expand').onclick = () => {
  if (selected >= 0 || !stages[level+1]) return;
  room = stages[++level];
  items.push(...room.additions);
  const bounds = dimensions(room);
  canvas.width = background.width = bounds.width;
  canvas.height = background.height = bounds.height;
  chef.expand(room);
  const next = stages[level+1];
  button('size').textContent = room.columns + ' × ' + room.rows;
  canvas.setAttribute('aria-label', 'Лапшичная KOMACHI, ' + room.columns + ' на ' + room.rows + ' клеток');
  button('expand').textContent = next ? 'Расширить до ' + next.columns + '×' + next.rows : 'Максимальный размер';
  button('expand').disabled = !next;
  render();
  view(zoom);
};
new ResizeObserver(() => view(zoom)).observe(stage);
stage.onwheel = e => {
  e.preventDefault();
  const next = clampZoom(zoom * Math.exp(-e.deltaY * .002));
  const rect = stage.getBoundingClientRect();
  view(next, (e.clientX-rect.left-rect.width/2-x)*(1-next/zoom),
    (e.clientY-rect.top-rect.height/2-y)*(1-next/zoom));
};
const pointers = new Map<number, PointerEvent>();
let drag: {start: PointerEvent; item: Item; scale: number} | undefined;
stage.onpointerdown = e => {
  if (!loaded || e.button !== 0 || (e.target instanceof Element && e.target.closest(".lock"))) return;
  stage.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, e);
  if (pointers.size > 1) {
    if (drag) items[selected] = drag.item;
    drag = undefined;
    render();
    return;
  }
  if (!layers.furniture) return;
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width/canvas.width, rect.height/canvas.height);
  const u = (e.clientX-rect.left-rect.width/2)/scale + canvas.width/2;
  const v = (e.clientY-rect.top-rect.height/2)/scale + canvas.height/2;
  const hit = pick(items,selected,u,v,room);
  if (hit < 0 || (selected >= 0 && selected !== hit)) return;
  if (selected < 0) {
    selected = hit;
    original = items[hit];
    render();
  }
  drag = { start:e, item:items[hit], scale };
};
function release(e: PointerEvent) {
  if (!pointers.delete(e.pointerId)) return;
  if (drag && (e.type !== 'pointerup' || conflict(items,selected,items[selected],room))) {
    items[selected] = drag.item;
    render();
  }
  drag = undefined;
}
stage.onpointerup = stage.onpointercancel = stage.onlostpointercapture = release;
stage.onpointermove = e => {
  const prev = pointers.get(e.pointerId);
  if (!prev) return;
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
