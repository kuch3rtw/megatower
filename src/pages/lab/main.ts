import { draw, ready, pick, delta } from './room';
import { initial, names, size, rotate, conflict, points, type Item } from './layout';

const canvas = document.querySelector('canvas')!;
const stage = document.querySelector('main')!;
const status = document.querySelector('output')!;
const button = (id: string) => document.getElementById(id) as HTMLButtonElement;
const layers = { walls: true, furniture: true, grid: false };
const items = [...initial];
let selected = -1;
let original: Item | undefined;
let loaded = false;
function render() {
  const item = items[selected];
  button('tools').hidden = !!item;
  button('editor').hidden = !item;
  if (item) {
    const error = conflict(items,selected,item);
    const slots = points(items,selected,item);
    const blocked = slots.some(p => p.blocked);
    button('label').textContent = names[item.kind] + ' · ' + size(item).join('×') +
      (item.kind === 'stool' ? '' : ' · ' + item.angle + '°');
    const hint = button('hint');
    hint.textContent = error || (blocked ? '× Подход перекрыт' : item.kind === 'stool' ?
      'Перетащите на свободную клетку' : 'Р — рабочая точка' + (item.kind === 'bar' ? ' · Г — гость' : ''));
    hint.classList.toggle('warn', !!error || blocked);
    button('rotate').hidden = item.kind === 'stool';
    button('apply').disabled = !!error;
  }
  draw(canvas.getContext('2d')!, layers, items, selected);
}
function finish(save: boolean) {
  if (!original || (save && conflict(items,selected,items[selected]))) return;
  if (!save) items[selected] = original;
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
function view(scale: number, dx = 0, dy = 0) {
  zoom = Math.min(4, Math.max(1, scale));
  const w = stage.clientWidth, h = stage.clientHeight;
  const fit = Math.min(w / canvas.width, h / canvas.height) * zoom;
  const limitX = Math.max(0, (canvas.width * fit - w) / 2);
  const limitY = Math.max(0, (canvas.height * fit - h) / 2);
  x = Math.max(-limitX, Math.min(limitX, x + dx));
  y = Math.max(-limitY, Math.min(limitY, y + dy));
  canvas.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`;
  button('reset').textContent = Math.round(zoom * 100) + '%';
}
button('plus').onclick = () => view(zoom * 1.25);
button('minus').onclick = () => view(zoom / 1.25);
button('reset').onclick = () => view(1);
window.onresize = () => view(zoom);
stage.onwheel = e => {
  e.preventDefault();
  const next = Math.min(4, Math.max(1, zoom * Math.exp(-e.deltaY * .002)));
  const rect = stage.getBoundingClientRect();
  view(next, (e.clientX-rect.left-rect.width/2-x)*(1-next/zoom),
    (e.clientY-rect.top-rect.height/2-y)*(1-next/zoom));
};
const pointers = new Map<number, PointerEvent>();
let drag: {start: PointerEvent; item: Item; scale: number} | undefined;
stage.onpointerdown = e => {
  if (!loaded || e.button !== 0) return;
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
  const hit = pick(items,selected,u,v);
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
  if (drag && (e.type !== 'pointerup' || conflict(items,selected,items[selected]))) {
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
    view(zoom * distance(e) / Math.max(1, distance(prev)));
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
