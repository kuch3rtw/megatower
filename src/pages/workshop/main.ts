import { Game, gear, mods } from '../shift/game';
import { hints, svg } from '../shift/icons';
import { installed, readKit, saveKit, togglePart, type Part } from '../shift/kit';
import { createStage } from '../shift/figures';
import { Motion } from '../shift/motion';
import runner from '../../../art/shift/runner.bin?url';

const $ = (id: string) => document.getElementById(id)!;
const canvas = document.querySelector('canvas')!;
const ctx = canvas.getContext('2d')!;
const kit = readKit();
const actor = new Game(kit.loadout, kit.armored);
const motion = new Motion(false);
const labels = { ...gear, armor: 'Броня' };
let selected: Part | undefined;
const angles: Record<Part, number> = { magnet: 1.75, blink: 2.1, optic: 0.74, chance: 3.62, armor: 1.1 };
const buttons = new Map<Part, HTMLButtonElement>();
let yaw = 0.55,
  target = yaw,
  close = false;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
function sync() {
  actor.armor = actor.armored;
  for (const [id, b] of buttons) {
    b.setAttribute('aria-pressed', String(installed(actor, id)));
    b.classList.toggle('selected', selected === id);
  }
  if (selected) {
    const on = installed(actor, selected);
    $('partName').textContent = labels[selected];
    $('state').textContent = on ? 'Установлено' : 'Снято';
    $('state').classList.toggle('on', on);
    $('description').textContent = hints[selected];
  }
  $('count').textContent = actor.loadout.length + Number(actor.armored) + ' / ' + buttons.size;
}
for (const id of [...mods, 'armor'] as const) {
  const button = document.createElement('button');
  button.innerHTML = svg(id) + '<span>' + labels[id] + '</span>';
  button.onclick = () => {
    selected = id;
    togglePart(actor, id);
    sync();
    target += Math.atan2(Math.sin(angles[id] - target), Math.cos(angles[id] - target));
    if (!saveKit(actor)) $('status').textContent = 'Хранилище недоступно. Комплект не сохранён для миссии.';
  };
  buttons.set(id, button);
  $('parts').append(button);
}
sync();
addEventListener('pageshow', (e) => {
  if (e.persisted) {
    Object.assign(actor, readKit());
    sync();
  }
});
$('left').onclick = () => (target -= Math.PI / 4);
$('right').onclick = () => (target += Math.PI / 4);
function showCloseup(on: boolean) {
  close = on;
  document.querySelector('img')!.sizes = close
    ? '(max-width: 800px) 190vw, 1400px'
    : '(max-width: 800px) 96vw, 700px';
  $('bay').classList.toggle('close', close);
  $('zoom').setAttribute('aria-pressed', String(close));
  $('zoom').innerHTML = close ? svg('minus') + 'Общий вид' : svg('zoom') + 'Приблизить';
}
showCloseup(false);
$('zoom').onclick = () => showCloseup(!close);
const bay = $('bay');
let drag: number | undefined,
  x = 0;
bay.onpointerdown = (e) => {
  if (drag !== undefined) return;
  drag = e.pointerId;
  x = e.clientX;
  bay.setPointerCapture(drag);
};
bay.onpointermove = (e) => {
  if (e.pointerId !== drag) return;
  target += ((e.clientX - x) * Math.PI * 2) / bay.clientWidth;
  x = e.clientX;
};
bay.onlostpointercapture = () => {
  drag = undefined;
};
async function preview() {
  const size = Math.min(1024, Math.max(602, Math.ceil(bay.clientWidth * devicePixelRatio)));
  const stage = await createStage([runner], undefined, size).catch(() => undefined);
  if (!stage) {
    const sheet = new Image();
    $('status').textContent = 'Для просмотра модулей на модели нужен WebGL 2.';
    const views = import.meta.glob<string>('../../../art/komachi-chef/crew/shift_*.webp', {
      eager: true,
      import: 'default',
    });
    let angle = -1;
    const fallback = () => {
      const next = (((Math.round((target * 2) / Math.PI) % 4) + 4) % 4) * 90;
      if (next !== angle) {
        angle = next;
        sheet.src = views['../../../art/komachi-chef/crew/shift_' + angle + '.webp'];
      }
      requestAnimationFrame(fallback);
    };
    sheet.onload = () => {
      ctx.clearRect(0, 0, 602, 602);
      ctx.drawImage(sheet, 0, 0, 264, 348, 106, 29, 390, 514);
    };
    fallback();
    return;
  }
  canvas.width = canvas.height = size;
  let last = 0;
  function paint(now: number) {
    requestAnimationFrame(paint);
    if (document.hidden) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    if (dt < 0.015) return;
    last = now;
    yaw += (target - yaw) * (reduced ? 1 : 1 - Math.exp(-dt * 15));
    actor.facing = yaw;
    motion.update(actor, reduced ? 0 : now / 1000);
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(stage!(0, motion.bones, yaw), 0, 0);
  }
  requestAnimationFrame(paint);
}
void preview();
