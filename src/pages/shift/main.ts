import { fixtures, hitPanel, nearby } from './interactions';
import { missionMap, type Room } from './missionMap';
import { svg } from './icons';
import { readKit } from './kit';
import { Guide, type Hint } from './guide';
import { hitsCart } from './projection';
import { doorwayStep, hitsCase, vaultFloor } from './vaultTap';
import {
  Game,
  diagnosticDuration,
  tunnelCover,
  fixed,
  machines,
  relay,
  pace,
  seconds,
  cloakDuration,
  gear,
  controls,
  names,
  pt,
  dist,
  type Item,
  type Mod,
  type Point,
} from './game';
import { camera, draw, floor, hit, hitsCard, hitsReceiving, preload, resize, screen } from './view';
import { ventHit } from './ventilation';
import { toggleSound, step, cue, motor } from './sound';

const $ = (id: string) => document.getElementById(id) as HTMLButtonElement;
const canvas = document.querySelector('canvas')!,
  dialog = document.querySelector('dialog')!;
const describe: Record<Item, string> = {
  barrel: 'На полу следы от обода. Будет слышен скрежет',
  service: 'Вниз ведёт лестница',
  rail: 'С кейсом придётся шумно перебросить его',
  tunnel: 'Внутри можно затаиться и развернуться',
  door: 'Нужен пропуск №09. Без карты — через перила',
  case: 'Коснись кейса, чтобы забрать его',
  cart: 'Свайп по грузу или тап по основанию. Грохот скроет шум на 5 с',
  light: 'Гасит свет на складе и в приёмке. Охрана видит хуже',
  computer: 'Диагностика отключит лазеры на 8 с',
  locker: 'Спрячься, пока охранник не видит. Тап по сцене — выйти',
  lift: 'Звонок отвлечёт охранника',
  radio: 'Через 4 с отвлечёт охранника',
};
const labels = { ...gear, quiet: 'Тихо' };
const press = (b: HTMLElement, on: boolean) => {
  if (b.getAttribute('aria-pressed') !== String(on)) b.setAttribute('aria-pressed', String(on));
};
const visible = (id: string, on: boolean) => {
  const el = $(id);
  if (el.hidden === on) el.hidden = !on;
};
const fmt = (n: number) =>
  [Math.floor(n / 60), Math.floor(n) % 60].map((k) => String(k).padStart(2, '0')).join(':');
const key = 'megatower.shift';
type Run = {
  time: number;
  won: boolean;
  loadout: Mod[];
  armor: boolean;
  seen: number;
  used: string[];
  trail: Point[];
  cargo: boolean;
  rating?: string;
};
let runs: Run[] = [];
let guide = true;
let lesson = new Guide();
function setGuide(on: boolean) {
  guide = on;
  signature = '';
  try {
    localStorage.setItem(key + '.guide', String(on));
  } catch {}
}
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(runs));
  } catch {
    g.note('История доступна до закрытия страницы');
  }
}
try {
  // Older saves have no timestamps. Keep each list in order, newest build first.
  const stored = localStorage.getItem(key);
  if (stored !== null) runs = JSON.parse(stored);
  let preference = localStorage.getItem(key + '.guide');
  for (const suffix of ['02c', '02b', '02a', '01c', '01b', '01a', '1']) {
    const old = key + '.' + suffix;
    preference ??= localStorage.getItem(old + '.guide');
    if (stored === null && runs.length < 20) {
      try {
        const previous = JSON.parse(localStorage.getItem(old) ?? '[]');
        if (Array.isArray(previous)) runs.push(...previous.slice(0, 20 - runs.length));
      } catch {}
    }
  }
  guide = preference !== 'false';
} catch {}
let g: Game,
  paused = false,
  ready = false,
  aim: '' | 'magnet' | 'blink' = '';
let dirty = true;
let previous: Point[] | undefined,
  signature = '',
  last = 0;
function button(parent: string, label: string, fn: () => void, css = '') {
  const el = document.createElement('button');
  el.className = css;
  el.textContent = label;
  el.onclick = () => {
    fn();
    sync();
  };
  $(parent).append(el);
  return el;
}
for (const id of ['help', 'history', 'close', 'zoom', 'pause'] as const) $(id).innerHTML = svg(id);
$('sound').innerHTML = svg('muted');
$('start').innerHTML += ' ' + svg('arrow');
$('sound').onclick = async () => {
  try {
    const on = await toggleSound();
    $('sound').innerHTML = svg(on ? 'sound' : 'muted');
    press($('sound'), on);
  } catch {
    g.note('Звук недоступен');
  }
};
for (const [action, label] of [['exit', 'К складу'], ['wires', 'К кабелю'], ['duct', 'К приёмке']] as const) {
  const control = button('duct-controls', label, () => {
    g.go(relay[action], paused);
  });
  control.dataset.target = action;
}
const mapRooms = {
  hall: ['Склад', 'на складе'],
  bay: ['Приёмка', 'в приёмке'],
  vent: ['Вентиляция', 'в вентиляции'],
} as const;
type Practice = Room | 'descent';
let practice: Practice | undefined;
function reset(start: boolean, room?: Practice) {
  practice = room;
  const { loadout } = readKit();
  dialog.close();
  paused = false;
  aim = '';
  signature = '';
  const wasPlaying = g?.started;
  g = new Game(loadout);
  if (practice === 'descent') g.startDescentPractice();
  else if (practice === 'bay') g.startBayPractice();
  else if (practice === 'vent') g.startVentPractice();
  else if (start) g.boardLift();
  lesson = new Guide(new Set(runs.flatMap((r) => r.used)));
  if (!start || wasPlaying || practice === 'descent') zoomTo(1);
  $('setup').classList.toggle(
    'equipped',
    controls.some((id) => loadout.includes(id)),
  );
  $('map').setAttribute('aria-label', 'Карта помещений');
  visible('setup', !start);
  visible('playing', start);
  visible('pause', start);
  if (!start) {
    $('detail').textContent = 'Коснись предмета на складе, чтобы узнать, как он работает.';
  } else {
    $('controls').replaceChildren();
    for (const id of ['quiet', ...controls] as const) {
      if (id !== 'quiet' && !g.loadout.includes(id)) continue;
      const b = button('controls', '', () => {
        if (id === 'quiet') g.quiet = !g.quiet;
        else if (id === 'optic') g.activate(id);
        else if (aim === id) aim = '';
        else if (g.activate(id)) {
          g.focus = undefined;
          aim = id;
        } else g.note('Для активации остановись на открытом месте');
      });
      b.id = id;
      b.innerHTML = svg(id) + '<span>' + labels[id] + '</span>';
    }
  }
  sync();
  if (ready) resize();
}
$('start').onclick = () => reset(true);
function modal(title: string) {
  dirty = true;
  dialog.classList.remove('hit', 'map');
  $('title').textContent = title;
  $('actions').replaceChildren();
  $('body').replaceChildren();
  visible('close', true);
  if (!dialog.open) dialog.showModal();
}
function dismiss() {
  dialog.close();
  if (g.outcome) reset(false);
}
$('map').onclick = () => {
  modal('Карта помещений');
  dialog.classList.add('map');
  const rooms = document.createElement('div');
  rooms.className = 'room-choice';
  const plan = document.createElement('div');
  $('body').append(rooms, plan);
  let selected: Room = g.inRelay ? 'vent' : g.inReceiving ? 'bay' : 'hall';
  const canStart = !g.started || !!practice;
  const action = button('actions', '', () => canStart ? reset(true, selected) : dismiss(), 'primary');
  const descent = canStart ? button('actions', 'Проверить спуск со склада', () => reset(true,'descent')) : undefined;
  if (canStart) $('actions').insertAdjacentHTML('beforeend', '<small>Тестовая попытка без записи в историю</small>');
  function select(room: Room) {
    selected = room;
    if (descent) descent.hidden = room !== 'vent';
    plan.innerHTML = missionMap(g, room);
    rooms.querySelectorAll('button').forEach(el => press(el, el.dataset.room === room));
    action.textContent = !canStart ? 'Продолжить'
      : 'Начать ' + mapRooms[room][1];
  }
  for (const [id, [label]] of Object.entries(mapRooms)) {
    if (id === 'vent' && !canStart && !g.ductKnown) continue;
    const tab = document.createElement('button');
    tab.dataset.room = id;
    tab.textContent = label;
    rooms.append(tab);
  }
  plan.onclick = rooms.onclick = e => {
    const target = e.target as Element;
    const stop = target.closest('[data-stop]')?.getAttribute('data-stop');
    if (stop != null) {
      const active = plan.querySelector('.places [aria-pressed=true]')?.getAttribute('data-stop');
      plan.querySelectorAll<HTMLElement>('[data-stop]').forEach(el => {
        const on = active !== stop && el.dataset.stop === stop;
        el.classList.toggle('picked', on);
        if (el instanceof HTMLButtonElement) {
          press(el, on);
          const info = el.querySelector('small')!;
          info.textContent = (on ? info.dataset.detail : info.dataset.hint)!;
        }
      });
      return;
    }
    const id = target.closest('[data-room]')?.getAttribute('data-room');
    if (id === 'hall' || id === 'bay' || id === 'vent') select(id);
  };
  select(selected);
};
$('close').onclick = dismiss;
dialog.oncancel = (e) => {
  e.preventDefault();
  dismiss();
};
function optionRun(r: Run, compare = false) {
  const el = document.createElement('div');
  el.className = 'attempt';
  const summary =
    (r.loadout.map((i) => gear[i]).join(' + ') || 'Без имплантов') + (r.armor ? ' · броня' : '');
  el.innerHTML =
    '<div class="row"><strong class="' +
    (r.won ? 'ok' : '') +
    '">' +
    fmt(r.time) +
    ' · ' +
    (r.won ? 'Успех' : 'Провал') +
    '</strong></div>';
  const p = document.createElement('p');
  p.textContent = summary + ' · обнаружений ' + r.seen;
  el.append(p);
  const involved = document.createElement('p');
  involved.textContent = r.used.join(' / ') || 'Только движение';
  el.append(involved);
  if (r.rating) {
    const rating = document.createElement('p');
    rating.textContent = 'Впечатление · ' + r.rating;
    el.append(rating);
  }
  if (compare) {
    const b = document.createElement('button');
    b.textContent = previous === r.trail ? 'Убрать путь' : 'Показать путь';
    b.onclick = () => {
      previous = previous === r.trail ? undefined : r.trail;
      dismiss();
      if (previous) g.note('Прошлый путь отмечен сиреневым');
    };
    el.firstChild!.appendChild(b);
  }
  $('body').append(el);
}
function history() {
  modal('История попыток');
  $('body').innerHTML = runs.length
    ? '<p>Последние 20 исходов на этом устройстве. Наложи маршрут на склад и попробуй пройти иначе.</p>'
    : '<p>Здесь появятся пройденные и проваленные вылазки. Попробуй сравнить разные наборы имплантов.</p>';
  for (const r of runs) optionRun(r, true);
  button('actions', 'Назад', dismiss);
}
$('history').onclick = history;
$('help').onclick = () => {
  modal('Тихий груз');
  $('body').innerHTML = `<p><b>Дежурный в голубом.</b> Чтобы войти в приёмку, укради у него голубой пропуск №10. Считыватель проверяет каждого, даже когда дверь открыта. Янтарная карта №09 открывает хранилище и гасит лазеры до закрытия двери. Её можно снять с пояса патрульного или забрать из настенного короба в приёмке. Подкрадись со спины в режиме «Тихо» и коснись руки. Из приёмки можно выйти без карты.</p>
 <p><b>Приёмка.</b> Пульт на контейнерах слева от перил выпускает пар между конвейером и стеллажом. На 8 секунд он закрывает подход к коробу от охраны справа. Подойдя вплотную, охранник всё ещё может задержать тебя. Справа можно отправить ложную партию. Дежурный проверит шум у шторы, а патрульный на складе получит вызов к лифту. Охранники не бросят погоню ради груза. Осмотри сервисный отсек и дальний проход за посылками.</p>
 <p><b>Коснись пола, чтобы идти.</b> Выбирай момент сам. Рэн огибает препятствия, но не избегает взгляда охранника.</p>
 <p><b>Коснись предмета один раз.</b> Рэн подойдёт и воспользуется им. Дверь 09 ведёт в хранилище. Остерегайся красных лучей. Вернись с кейсом в лифт. Присмотрись к движению ручек, защёлок и рычагов. Янтарный свет отмечает цель.</p>
 <p>В шкафу можно спрятаться. Щиток гасит свет в обеих комнатах. Оба охранника видят хуже, а патрульный идёт к щитку. На паузе можно задать путь несколькими касаниями. Щипок меняет масштаб, свайп двигает камеру.</p>
 <p><b>Гайка для отвлечения.</b> Когда Рэн стоит, проведи от него к свободной точке на полу. Отпусти палец, чтобы бросить, или верни его к Рэну для отмены. У Рэна одна гайка. Запасную можно найти в ящике с инструментами. Охранник может пойти на звон после удара.</p>
 <p><b>Охрана К-17.</b> Красные лучи блокируют эвакуацию, если их пересечь. У датчиков отдельное питание. Отключение света их не остановит.</p>
 <p><b>Компьютер.</b> Диагностика отключит лазеры на 8 секунд. Когда отсчёт закончится, система проверит подставку. Если К-17 пропал, охранник пойдёт к лифту. Его можно отвлечь. Уйди из периметра до включения лучей, даже если уже взял кейс.</p>
 <p><b>Кейс.</b> Остановись и нажми «Положить». Тап по К-17 вернёт его в руки, если успеешь раньше охранника. Заметив кейс на полу, он отнесёт его обратно в хранилище.</p>
 <p><b>Дверь 09.</b> Чтобы открыть дверь с любой стороны, нужен пропуск №09. Пока дверь открыта, лазеры погашены. Коснись сдвинутой влево створки, чтобы закрыть её и снова включить лучи. Тап по порогу или полу за ним ведёт через открытый проём. У закрытой двери патрульный потянется за картой. Если ты её украл, он поднимет тревогу. В открытое хранилище он войдёт на проверку и оставит дверь открытой. Запасная карта из приёмки оставляет оригинал у патрульного.</p>
 <p><b>Перила.</b> Без карты возвращайся тем же путём. Прыжок через перила оставляет лазеры активными. Рэн перебросит кейс и прыгнет следом. Нажми «Остаться», чтобы пропустить прыжок. Тихий шаг приглушает приземление Рэна, но удар кейса всё равно слышен. Задержи палец на перилах, чтобы увидеть радиус шума. Сдвинь палец в сторону для отмены.</p>
 <p><b>Лаз.</b> В пути нажми «Затаиться», чтобы переждать патруль под стеллажом. Можно выползти вперёд или вернуться. С кейсом Рэн ползёт дольше, а металл скребёт по полу.</p>
 <p>«Только подойти» оставит маршрут без действия. «Стоп» отменяет подход и действие. Низкие жёлтые перила пропускают магнит и скачок.</p>
 <p><b>Стоять!</b> Когда охранник узнает Рэна, у тебя есть короткая фора. Беги за угол или высокий стеллаж. Включай «Тихо», чтобы скрыться за низким грузом. Красная шкала показывает, насколько близко преследователь.</p>
 <p><b>Рация.</b> В одной комнате напарник слышит окрик. В другой он получает вызов и идёт прикрыть дверь №10. Если преследователь видит переход, он бежит следом. За дверью сразу уходи с линии обзора.</p>
 <p><b>Потеря контакта.</b> Пока охранник проверяет последнее место встречи, оставайся вне его сектора. Успеешь оторваться — сможешь продолжить вылазку. Вплотную охранник попробует схватить Рэна. Можно бросить кейс, чтобы бежать быстрее.</p>
 <p><b>Снаряжение.</b> «Последний шанс» скроет Рэна на 1,2 секунды при первом обнаружении. Охрана не стреляет, поэтому броня остаётся в мастерской.</p>
 <p><b>Карта доступа.</b> Включи «Тихо» и подкрадись со спины. Когда над охранником появится рука, коснись её, самого охранника или пропуска. Крестик отменяет кражу. Рэн может сделать последний шаг сам и дождаться, пока охранник вернёт карту на пояс. Если охранник уйдёт или обернётся, кража отменится. Дай ему отойти и коснись двери 09. Пока створка открыта, датчики К-17 отключены. При блокировке охраной карта не поможет.</p>
 <p><b>Грузовая платформа.</b> Тап по основанию толкает тележку, по грузу выбирает пол за ним. Свайп по грузу задаёт направление толчка. На 5 с грохот заглушит шаги и скрежет поблизости. Охранник может пойти на звук. Чтобы скрыться за грузом на платформе, включи «Тихо». <b>Шкаф</b> спрячет Рэна, если охранник не видел, как он вошёл. Коснись сцены, чтобы выйти. Тап по полу сразу задаст маршрут.</p>
 <p><b>Магнит</b> притягивает кейс и платформу. Им можно закрыть дверь №09. <b>Скачок</b> переносит в подсвеченную точку. <b>Оптика</b> показывает, куда пойдёт охранник за 8 с, если его не отвлечь.</p>`;
  const toggle = button('body', guide ? 'Скрыть подсказки на складе' : 'Показать подсказки на складе', () => {
    setGuide(!guide);
    dismiss();
  });
  $('body').prepend(toggle);
  button('actions', 'Понятно', dismiss, 'primary');
};
function finish() {
  if (practice) {
    modal(g.outcome === 'won' ? 'Груз доставлен' : 'Тест завершён');
    $('body').textContent = g.reason || 'Тестовая попытка завершена';
    button('actions', practice === 'descent' ? 'Повторить спуск' : 'Повторить ' + mapRooms[practice][1], () => reset(true, practice), 'primary');
    button('actions', 'К началу', () => reset(false));
    return;
  }
  const r: Run = {
    time: seconds(g.time),
    won: g.outcome === 'won',
    cargo: g.cargo,
    loadout: g.loadout,
    armor: g.armored,
    trail: g.trail,
    seen: g.seen,
    used: [...g.used],
  };
  runs = [r, ...runs].slice(0, 20);
  if (r.won && guide) setGuide(false);
  save();
  modal(r.won ? (r.seen ? 'Груз доставлен' : 'Чистая работа') : g.detained ? 'Рэн задержан' : 'Рэн пойман');
  if (!r.won && g.fired?.t === g.time) dialog.classList.add('hit');
  const stars = Number(r.cargo) + Number(r.won) + Number(r.won && !r.seen);
  $('body').innerHTML =
    '<div class="stars">' +
    '★'.repeat(stars) +
    '☆'.repeat(3 - stars) +
    '</div><p>' +
    (r.won
      ? 'Кейс доставлен.'
      : g.passAlarm
      ? 'Патрульный обнаружил пропажу карты №09. В следующий раз открой дверь до его возвращения или возьми запасную карту в приёмке.'
      : g.detained
      ? g.reason + '. Попробуй свернуть за укрытие раньше.'
      : g.alarm
      ? 'Сработала сигнализация К-17. Поищи, откуда запитаны датчики.'
      : g.reason + '. Попробуй изменить маршрут или отвлечь охранника.') +
    '</p>';
  optionRun(r);
  const rating = document.createElement('section');
  rating.className = 'rating';
  rating.innerHTML = '<p>Как тебе эта попытка?</p>';
  for (const name of ['Скучно', 'Нормально', 'Затянуло']) {
    const b = document.createElement('button');
    b.textContent = name;
    b.onclick = () => {
      r.rating = r.rating === name ? undefined : name;
      rating.querySelectorAll('button').forEach((score) => press(score, score.textContent === r.rating));
      save();
    };
    rating.append(b);
  }
  $('body').append(rating);
  if (runs[1]) {
    const h = document.createElement('p');
    h.textContent = 'Предыдущая попытка';
    $('body').append(h);
    optionRun(runs[1], true);
  }
  button('actions', 'Ещё раз', () => reset(true), 'primary');
  button('actions', 'В мастерскую', () => location.assign('./workshop.html'));
  button('actions', 'История попыток', history);
}
const stealButton = $('steal');
stealButton.onpointerdown = (e) => stealButton.setPointerCapture(e.pointerId);
stealButton.onclick = () => {
  if (!paused && !aim) {
    if (g.watch?.canSteal(g) && !g.preparingTheft) g.watch.steal(g);
    else g.requestTheft();
  }
  sync();
};
$('drop').onclick = () => {
  if (!paused && !aim) g.dropCase();
  sync();
};
$('pause').onclick = () => {
  paused = !paused;
  aim = '';
  sync();
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden && g.started && !g.outcome) {
    paused = true;
    sync();
  }
});
function act(id: Item) {
  if (paused) {
    g.note('Сними паузу для действия');
    return;
  }
  g.use(id);
  if (g.outcome) finish();
}
function context(hint?: Hint) {
  const suggested = hint === 'step' ? undefined : hint;
  const reading = g.readingDispatch;
  const id =
    g.focus ?? (reading ? 'computer' : suggested) ?? g.available.find((id) => id !== 'lift' || g.cargo);
  let key = [
    id,
    reading,
    aim,
    !!g.route.length,
    g.open,
    g.cargo,
    g.parcel.kind,
    g.power,
    g.hidden,
    g.leavingLocker,
    !!g.radioAt,
    paused,
    g.focus,
    g.cart.x,
    g.trail.length === 1,
    g.used.size,
    g.boltsLeft, g.monitorOn, g.steamPrimed, g.toolsEmpty,
    g.pos.x,
    g.pos.y,
  ].join(',');
  if (id === 'case') key += g.ready.magnet <= g.time;
  if (g.route.length || g.queued)
    key = [
      'walk',
      g.transit?.id,
      g.beforeVault,
      g.transit?.hold,
      g.waitingInside,
      g.crossingProgress < tunnelCover.end,
      paused,
      g.focus,
      g.quiet,
      g.queued?.label,
      !!g.route.length,
    ].join(',');
  else key += g.quiet;
  key += ':' + g.ascending + ':' + g.departing + ':' + g.security;
  const localPanel = g.inReceiving && !g.route.length ? nearby(g) : undefined;
  key += [
    localPanel?.id,
    g.doorLocked,
    !!g.diagnosticLeft,
    g.hasCard,
    g.hasTen,
    g.watch?.canSteal(g),
    g.cabinet.collecting,
    g.machineOrder,
    Math.ceil(g.steamLeft),
    g.beltProgress < 1,
    g.radioCut, g.cacheEmpty, g.divertingPatrol,
    g.behindGuard,
    g.canPrepareTheft,
    g.preparingTheft,
    g.cardCheck > 0,
    g.guardingHatch,
    g.mode,
    g.inBeam,
    g.approachingHatch,
    g.inReceiving,
    g.crossingRequested,
    g.inReceiving && g.thresholdWatched,
    g.inRelay,
    g.relayOrder, g.ductKnown, g.transit?.up, g.cutting, g.barrelMovedAt, g.circuit,
    g.inRelay && g.sees(fixed.service),
  ].join('/');
  if (key === signature) return;
  signature = key;
  $('context').replaceChildren();
  const text = (name: string, sub: string) => {
    const el = document.createElement('div');
    el.innerHTML = '<b>' + name + '</b><p>' + sub + '</p>';
    $('context').append(el);
  };
  const cancel = () => {
    const b = button(
      'context',
      '',
      () => {
        g.focus = undefined;
        aim = '';
      },
      'cancel',
    );
    b.innerHTML = svg('close');
    b.setAttribute('aria-label', 'Отмена');
  };
  if (paused) {
    text(
      'Пауза',
      g.relayOrder
        ? g.relayOrder === 'wires'
          ? 'К кабелю К-17'
          : g.relayOrder === 'duct' ? 'К решётке' : g.relayOrder === 'exit' ? 'К лестнице' : 'К оборудованию'
        : g.queued
        ? names[g.queued.id] + ' · ' + g.queued.label
        : g.focus
        ? names[g.focus]
        : g.leavingLocker
        ? 'Выйти из шкафа'
        : g.changingFloor ? 'Рэн на лестнице'
        : g.hidden
        ? 'Тап по сцене запланирует выход'
        : 'Касания пола добавляют точки пути',
    );
    if (!g.changingFloor && (g.crossingRequested || g.route.length || g.queued || g.leavingLocker || g.preparingTheft))
      button('context', 'Сбросить', () => g.stop());
    button('context', 'Заново', () => reset(false));
    return;
  }
  if (g.alarm) {
    text(g.alarmTitle, g.passAlarm ? 'Патрульный поднял тревогу' : 'Датчики выдали твою позицию');
    button('context', 'Заново', () => reset(true, practice));
    return;
  }
  if (g.changingFloor) {
    const bay = g.transit?.id === 'duct';
    text('Лестница · B1', !g.transit?.up ? 'Спуск в вентиляцию' : bay ? 'Подъём в приёмку' : 'Подъём на склад');
    return;
  }
  if (g.inRelay) {
    const atWarehouse = dist(g.pos, relay.exit) < .1;
    const atBay = dist(g.pos, relay.duct) < .1;
    const blocked = g.barrel === fixed.service;
    const nearCable = dist(g.pos, relay.wires) <= 1;
    const station = (['tools','monitor','valve'] as const).find(id => dist(g.pos,relay[id]) <= 1);
    const status = station === 'tools' ? g.toolsEmpty ? 'Ящик пуст' : 'Ящик с инструментами'
      : station === 'monitor' ? g.monitorOn ? 'Красный огонь — у люка охрана' : 'Камеры над люками'
      : station === 'valve' ? g.steamPrimed ? 'Пар готов к выходу в приёмку' : 'Продувка у короба №09'
      : '';
    const danger = (g.guardingHatch || g.approachingHatch) && dist(g.pos, relay.exit) <= 2;
    text('B1 · Вентиляция', danger ? g.status
      : g.cutting ? 'Рэн режет провода'
      : g.route.length ? 'Коснись пола, чтобы сменить цель'
      : atWarehouse ? (blocked ? 'Сверху бочка · Будет шумно' : g.sees(fixed.service) ? 'На выход смотрит охрана' : 'Лестница на склад')
      : atBay ? 'Выход за ящиками'
      : nearCable ? (g.circuit === 'off' ? 'Провода перерезаны' : 'Питание лазеров К-17')
      : status || 'Рэн идёт пригнувшись');
    if (g.route.length) button('context', 'Стоп', () => g.stop());
    else if (!g.cutting) {
      if (atWarehouse) button('context', blocked ? 'Сдвинуть' : 'На склад', () => g.operateRelay('exit'), 'primary');
      else if (atBay) button('context', 'В приёмку', () => g.operateRelay('duct'), 'primary');
      else if (nearCable && g.circuit === 'armed') button('context', 'Перерезать', () => g.operateRelay('wires'), 'primary');
      else if (station && !(station === 'tools' && g.toolsEmpty || station === 'monitor' && g.monitorOn))
        button('context', station === 'tools' ? 'Обыскать' : station === 'monitor' ? 'Включить' :
          g.steamPrimed ? 'Отменить' : 'Подать пар', () => g.operateRelay(station), 'primary');
      else button('context', 'Карта', () => $('map').click());
    }
    return;
  }
  if (g.relayOrder === 'duct') {
    text('К решётке', 'В вентиляцию');
    button('context', 'Стоп', () => g.stop());
    return;
  }
  if (g.watch?.canSteal(g) && !aim && !g.preparingTheft) {
    text('Пропуск №10 · Приёмка', 'Коснись руки, чтобы забрать карту');
    if (g.route.length) button('context', 'Стоп', () => g.stop());
    return;
  }
  if (g.receivingControls && aim) {
    text(labels[aim], aim === 'blink' ? 'Выбери подсвеченную клетку' : 'Коснись кейса');
    cancel();
    return;
  }
  if (g.machineOrder) {
    text(machines[g.machineOrder].label, machines[g.machineOrder].hint);
    button('context', 'Стоп', () => g.stop());
    return;
  }
  if (g.crossingRequested || (g.inReceiving && !g.transit)) {
    text(
      g.cabinet.collecting ? 'Открыть короб №09' : g.queued ? g.queued.label : g.inReceiving ? 'Приёмка · 10' : 'Дверь 10',
      !g.inReceiving ? (g.canEnterReceiving ? 'В приёмку' : 'Пропуск №10 у дежурного в голубом')
        : localPanel?.id === 'duct' ? 'Лаз за ящиками'
        : g.steamLeft ? 'Пар скрывает обзор · ' + Math.ceil(g.steamLeft) + ' с'
        : g.beltProgress < 1 ? 'Идёт отгрузка' : g.thresholdWatched ? 'Охранник у порога'
        : g.divertingPatrol ? g.status : g.radioCut ? 'Связь охраны отключена' : 'Порог свободен',
    );
    if (g.route.length) button('context', 'Стоп', () => g.stop());
    else if (localPanel?.def.mount && !g.cabinet.collecting && !g.queued)
      button('context', localPanel.id === 'cabinet' ? 'Взять №09' : localPanel.def.label,
        () => localPanel.activate(g, paused), 'primary');
    else button('context', 'Заново', () => reset(!!practice, practice));
    return;
  }
  if (g.departing) {
    text('Спуск на лифте', 'К-17 у Рэна');
    return;
  }
  if (g.ascending) {
    text(
      'Подъём на склад',
      g.route.length || g.queued ? 'Рэн двинется после стыковки' : 'Можно заранее выбрать путь',
    );
    if (g.route.length || g.queued) button('context', 'Сбросить', () => g.stop());
    return;
  }
  if (g.hidden) {
    text('Рэн в шкафу', 'Тап по сцене — выйти. Тап по полу сразу задаст путь');
    return;
  }
  if (g.beforeVault) {
    text('Бросок К-17', 'Рэн прыгнет за кейсом');
    button('context', 'Остаться', () => g.stop(), 'primary');
    return;
  }
  if (g.waitingInside) {
    text('Под стеллажом', g.transit!.to.y > fixed.tunnel.y ? 'Вперёд к лифту' : 'Вперёд к щитку');
    button('context', 'Назад', () => g.leaveTunnel(true));
    button('context', 'Вперёд', () => g.leaveTunnel(), 'primary');
    return;
  }
  if (g.transit?.id === 'tunnel' && g.crossingProgress < tunnelCover.end) {
    text(
      'Лаз под стеллажом',
      g.transit.hold ? 'Рэн остановится внутри' : g.cargo ? 'Кейс скребёт по полу' : 'Рэн ползёт под грузом',
    );
    if (!g.transit.hold) button('context', 'Затаиться', () => g.holdTunnel(), 'primary');
    return;
  }
  if (g.transit && !g.queued && g.route.length === 1) {
    text(
      g.transit.id === 'rail' ? names.rail : names.tunnel,
      g.transit.id === 'rail' ? 'Рэн перелезает через перила' : 'Рэн ползёт под грузом',
    );
    return;
  }
  if (g.route.length) {
    if (g.queued) {
      text(
        g.queued.id === 'cart' ? 'Платформа ' + (g.queued.dir === 1 ? '↘' : '↖') : names[g.queued.id],
        g.queued.id === 'cart' ? '5 с под прикрытием шума' : g.queued.label,
      );
      button('context', 'Только подойти', () => {
        g.queued = undefined;
        g.focus = undefined;
      });
    } else text('В пути', g.quiet ? 'Тихий шаг' : 'Коснись пола, чтобы сменить цель');
    button('context', 'Стоп', () => g.stop(), g.queued ? '' : 'primary');
    return;
  }
  if (aim) {
    text(gear[aim], aim === 'blink' ? 'Коснись подсвеченного места' : 'Выбери кейс, платформу или открытую дверь');
    cancel();
    return;
  }
  if ((g.behindGuard || g.canPrepareTheft) && !g.focus) {
    text(
      'Пропуск №09 · Хранилище',
      g.preparingTheft
        ? g.route.length
          ? 'Рэн подкрадывается со спины'
          : 'Рэн ждёт, пока карта вернётся на пояс'
        : g.cardCheck && g.quiet
        ? g.theftStep
          ? 'Рэн сделает шаг и дождётся карты'
          : 'Можно заранее дать команду на кражу'
        : g.theftStep
        ? 'Остался один тихий шаг'
        : g.quiet
        ? 'Сними с пояса, пока он не обернулся'
        : 'Подкрадись в режиме «Тихо»',
    );
    return;
  }
  if (id) {
    if (id === 'computer' && (g.diagnosticLeft || (reading && !g.canDiagnose))) {
      text(g.diagnosticLeft ? 'Диагностика К-17' : 'Накладная К-17', g.dispatchReport);
      return;
    }
    if (id === 'door' && !g.canOperateVault) {
      text(names.door, g.doorLocked ? 'Заблокирована охраной' : describe.door);
      if (g.focus) cancel();
      return;
    }
    text(
      names[id],
      id === 'computer' && !g.canDiagnose
        ? 'Состояние груза К-17'
        : id === 'door' && g.canScanCard
        ? g.circuit === 'off' ? 'Открой дверь пропуском №09' : 'Лазеры погаснут до закрытия двери'
        : id === 'door' && g.open
        ? 'Открыто. Тап по полу — идти'
        : id === 'case' && g.caseBehindDoor
        ? g.doorLocked
          ? 'Дверь 09 заблокирована. Путь через перила'
          : g.hasCard ? 'Хранилище закрыто' : describe.door
        : id === 'lift' && g.cargo
        ? 'Кейс у тебя'
        : id === 'light' && !g.power
        ? g.sensorsArmed
          ? 'Датчики К-17 на резервном питании'
          : 'Свет выключен'
        : id === 'rail' && g.caseAcrossRail
        ? 'К-17 лежит за перилами'
        : id === 'rail' && g.cargo
        ? 'Громкий удар, затем прыжок'
        : id === 'tunnel' && g.cargo
        ? '4,3 с · слышно скрежет'
        : describe[id],
    );
    if (id === 'case' && g.caseBehindDoor) {
      if (g.loadout.includes('magnet') && g.magnetic(id) && g.ready.magnet <= g.time)
        button(
          'context',
          'Притянуть',
          () => {
            g.use('case', true);
          },
          'primary',
        );
      else if (g.canScanCard)
        button(
          'context',
          'Приложить карту',
          () => {
            fixtures.door.activate(g);
          },
          'primary',
        );
    } else if (!g.near(id))
      button(
        'context',
        g.action(id),
        () => {
          fixtures[id].activate(g);
        },
        'primary',
      );
    else if (id === 'cart') {
      for (const d of [-1, 1] as const) {
        const b = button('context', d < 0 ? '↖' : '↘', () => fixtures.cart.activate(g, false, d), 'primary');
        b.disabled = !g.canRoll(d);
        b.setAttribute('aria-label', d < 0 ? 'Сдвинуть влево' : 'Сдвинуть вправо');
      }
    } else button('context', g.action(id), () => act(id), 'primary');
    if (g.focus) cancel();
  } else if (guide && g.parcel.kind === 'home') {
    text(
      g.trail.length === 1 ? 'Коснись пола, чтобы идти' : g.quiet ? 'Низкая стойка' : 'Обычный шаг',
      g.trail.length === 1
        ? 'Выбери любую свободную точку на полу.'
        : g.used.size
        ? 'Оранжевый сектор показывает, куда смотрит охранник.'
        : 'Коснись предмета, и Рэн сам подойдёт и воспользуется им.',
    );
    button('context', 'Заново', () => reset(false));
  } else {
    text(
      g.quiet ? 'Низкая стойка' : 'Обычный шаг',
      !g.boltsLeft ? 'Коснись пола или выбери предмет' : 'Свайп от Рэна — бросить гайку · ' + g.boltsLeft,
    );
    button('context', 'Заново', () => reset(false));
  }
}
function sync(hint?: Hint) {
  dirty = true;
  const put = (id: string, value: string) => {
    if ($(id).textContent !== value) $(id).textContent = value;
  };
  const countdown = g.diagnosticSeconds;
  const timer = $('timer');
  visible('pass09', g.hasCard);
  visible('pass10', g.hasTen);
  put('timer', fmt(countdown || seconds(g.time)));
  timer.classList.toggle('diagnostic', !!countdown);
  timer.classList.toggle('ending', countdown > 0 && countdown <= 3);
  if (countdown) timer.style.setProperty('--left', String(g.diagnosticLeft / diagnosticDuration));
  visible('controls', !g.inRelay);
  visible('duct-controls', g.inRelay);
  if (g.started && $('quiet').disabled !== g.departing) $('quiet').disabled = g.departing;
  put(
    'objective',
    g.alarm
      ? 'Лифт заблокирован'
      : g.changingFloor
      ? !g.transit?.up ? 'Спуск в вентиляцию' : g.transit.id === 'duct' ? 'Подъём в приёмку' : 'Подъём на склад'
      : g.inReceiving
      ? !g.hasCard ? 'Найди запасной пропуск №09' : 'Вернись на склад'
      : g.inRelay
      ? g.circuit === 'off'
        ? 'Питание лазеров К-17 отключено'
        : 'Найди кабель лазеров К-17'
      : practice === 'descent' && g.near('service')
      ? 'Проверка спуска в B1'
      : g.departing
      ? 'Покидаем склад'
      : countdown && g.parcel.kind !== 'home'
      ? 'К-17 · До проверки груза'
      : countdown
      ? 'К-17 · До включения лазеров'
      : g.cargo
      ? 'Доставь кейс в лифт'
      : g.parcel.kind === 'guard'
      ? 'К-17 у охранника'
      : g.parcel.kind === 'flight'
      ? 'Бросок через перила'
      : g.parcel.kind === 'floor'
      ? 'Забери К-17 с пола'
      : g.doorLocked && g.caseBehindDoor
      ? 'Забери кейс через перила'
      : g.canScanCard
      ? 'Приложи карту к двери 09'
      : 'Забери кейс К-17 и вернись в лифт',
  );
  const health = 'heart' + (g.armor ? ' armor' : '') + (g.chanceReady ? ' chance' : '');
  if ($('health').dataset.gear !== health) {
    $('health').dataset.gear = health;
    $('health').innerHTML =
      svg('heart') + (g.armor ? svg('armor') : '') + (g.chanceReady ? svg('chance') : '');
    $('health').setAttribute(
      'aria-label',
      'Рэн' + (g.armor ? ', броня' : '') + (g.chanceReady ? ', Последний шанс готов' : ''),
    );
  }
  const stealTen = g.watch?.canSteal(g) && !g.preparingTheft;
  const steal =
    !paused && !aim && !g.locked && (stealTen || g.canPrepareTheft || g.preparingTheft)
      ? camera.theftPrompt(screen(stealTen ? g.watch!.pos : g.guard), screen(g.pos), g.detected > 0 || g.mode !== 'patrol')
      : undefined;
  visible('steal', !!steal);
  if (steal) {
    stealButton.style.translate = `${steal.left}px ${steal.top}px`;
    stealButton.classList.toggle('side', steal.side);
    stealButton.classList.toggle('cancel', g.preparingTheft);
    const label = g.preparingTheft ? 'Отменить кражу' : stealTen ? 'Украсть карту 10' : 'Украсть карту';
    if (stealButton.getAttribute('aria-label') !== label) stealButton.setAttribute('aria-label', label);
  }
  put(
    'toast',
    !ready
      ? 'Прибытие на склад…'
      : g.time < g.reportUntil ? g.report
      : g.incoming ? 'Погоня · Охранник идёт через №10'
      : g.time < g.until &&
        !(g.focus === 'case' && g.caseBehindDoor && g.entryHintUntil > g.time && !g.danger)
      ? g.msg
      : previous && !g.started
      ? 'Прошлый путь отмечен сиреневым'
      : '',
  );
  visible('drop', g.canDrop && !paused && !aim);
  visible('toast', !steal && (!g.danger || g.mode === 'aim' || g.time < g.reportUntil || !!g.incoming));
  const cloaked = g.cloakLeft > 0 && !g.locked;
  const spotted = g.watch?.visible && !g.danger && !cloaked;
  const chase = g.localChase;
  visible('warning', !!chase || g.danger || cloaked || !!spotted);
  if (chase) {
    const lost = chase.lost > 0;
    const intercept = lost && chase.tunnelExit;
    const tunnelHint = g.transit?.id !== 'tunnel' ? 'Уйди от выхода' :
      g.waitingInside || g.transit.hold ? 'Пережди или вернись' : 'У выхода охрана · Затаись';
    const distance = g.chaseDistance;
    $('warning').classList.toggle('locked', !lost);
    $('warning').classList.remove('cloaked');
    const risk = lost ? 0 : Math.min(1, .69 / Math.max(distance, .01));
    $('warning').style.setProperty('--left', String(risk));
    put('phase', intercept ? 'Перехват у лаза' : chase.backup ? 'Подмога' : lost ? 'Контакт потерян' : chase.grip ? 'Вырвись!' : chase.reaction ? 'Рэн замечен' : 'Погоня');
    put('remaining', chase === g.pursuit ? 'Патруль' : 'Дежурный');
    put('pace', paused ? 'Пауза' : intercept ? tunnelHint : lost ? 'Оставайся вне сектора' : chase.grip ? 'Коснись пола, чтобы отбежать' : g.quiet ? 'Выключи «Тихо» и беги' : 'Скройся за укрытием');
  } else if (spotted) {
    $('warning').classList.toggle('locked', g.watch!.suspicion === 1);
    $('warning').classList.remove('cloaked');
    $('warning').style.setProperty('--left', String(1 - g.watch!.suspicion));
    put('phase', 'Дежурный');
    put('remaining', Math.round(100 * g.watch!.suspicion) + '%');
    put('pace', 'Уйди за укрытие');
  } else if (g.danger || cloaked) {
    const locked = g.mode === 'aim';
    const instruction = g.searchingBelow
      ? 'Уйди из луча'
      : g.canDuckOutOfSight
      ? 'Присядь · «Тихо»'
      : locked
      ? 'Найди укрытие'
      : 'Выйди из сектора';
    const remaining = cloaked ? g.cloakLeft : locked ? g.shot : (1 - g.detected) * g.recognitionTime;
    const fraction = remaining / (cloaked ? cloakDuration : locked ? g.aimDuration : g.recognitionTime);
    $('warning').classList.toggle('locked', locked);
    $('warning').classList.toggle('cloaked', cloaked);
    $('warning').style.setProperty('--left', String(Math.min(1, fraction)));
    put('phase', cloaked ? 'Последний шанс' : locked ? 'До выстрела' : 'До обнаружения');
    put('remaining', (Math.ceil(seconds(remaining) * 10) / 10).toFixed(1).replace('.', ',') + ' с');
    put('pace', paused ? 'Пауза' : cloaked ? 'Уйди за укрытие' : instruction);
  }
  visible(
    'intel',
    g.started &&
      (g.warehouseControls || g.alarm) &&
      !g.departing &&
      !g.danger &&
      !chase && !spotted &&
      !cloaked &&
      (g.cartRattle > 0 || g.optic || g.cardCheck > 0 || g.detected > 0 || g.mode !== 'patrol'),
  );
  if (!g.started) return;
  if ($('pause').getAttribute('aria-pressed') !== String(paused)) {
    press($('pause'), paused);
    $('pause').innerHTML = svg(paused ? 'play' : 'pause');
    $('pause').setAttribute('aria-label', paused ? 'Продолжить' : 'Пауза');
  }
  $('intel').classList.toggle('danger', g.alarm || g.outcome === 'lost');
  put(
    'intel',
    g.outcome === 'lost'
      ? g.reason
      : g.alarm
      ? 'До оцепления · ' + Math.ceil(seconds(g.lockdownLeft)) + ' с'
      : g.cartRattle > 0
      ? 'Грохот платформы · ' + Math.ceil(seconds(g.cartRattle)) + ' с'
      : g.cardCheck > 0
      ? 'Охранник проверяет карту'
      : g.mode === 'watchLift'
      ? g.status + ' · ' + Math.ceil(seconds(g.wait)) + ' с'
      : g.detected > 0 && !g.danger && g.mode !== 'report' && g.mode !== 'checkExit' && g.mode !== 'intercept'
      ? 'Вне сектора'
      : g.status +
        ((g.optic || ['intercept', 'inspect', 'report', 'recover', 'checkDoor', 'seal'].includes(g.mode)) &&
        g.wait
          ? ' · ' + seconds(g.wait).toFixed(1).replace('.', ',') + ' с'
          : ''),
  );
  press($('quiet'), g.quiet);
  for (const mod of controls) {
    if (!g.loadout.includes(mod)) continue;
    const b = $(mod),
      left = mod === 'optic' ? 0 : Math.max(0, Math.ceil(seconds(g.ready[mod] - g.time)));
    press(b, aim === mod || (mod === 'optic' && g.optic));
    const disabled =
      (!g.warehouseControls && !g.receivingControls) ||
      g.ascending ||
      g.departing ||
      !!left ||
      (mod !== 'optic' && (paused || g.hidden));
    if (b.disabled !== disabled) b.disabled = disabled;
    const txt = left ? left + ' с' : labels[mod],
      span = b.querySelector('span')!;
    if (span.textContent !== txt) span.textContent = txt;
  }
  context(hint);
}
function tap(p: Point) {
  if (g.locked || g.changingFloor || g.doorProgress < 1) return;
  if (g.inRelay) {
    const target = ventHit(camera, g, p);
    if (typeof target === 'string') g.operateRelay(target, paused);
    else if (target) g.go(target, paused);
    sync();
    return;
  }
  if (!paused && !aim && g.watch?.canSteal(g) &&
      dist(p, screen(g.watch.pos, 1.15)) < Math.max(15, 86 * camera.s)) {
    g.watch.steal(g);
    sync();
    return;
  }
  const panel = !aim && hitPanel(g, p, screen, camera.s);
  if (panel) {
    panel.activate(g, paused);
    sync();
    return;
  }
  if (!aim && hitsReceiving(g, p)) {
    if (g.started) g.approachReceiving(paused);
    else $('detail').textContent = 'Дверь 10 · Нужен пропуск дежурного в голубом';
    sync();
    return;
  }
  if (g.inReceiving && !g.receivingControls) {
    g.go(floor(p), paused);
    sync();
    return;
  }
  if (!g.started) {
    const focus = hit(g, p);
    g.focus = focus;
    if (focus)
      $('detail').textContent =
        names[focus] + ' · ' + (focus === 'case' ? 'Забери кейс и вернись с ним в лифт' : describe[focus]);
    else $('detail').textContent = 'Нажми «Начать вылазку», затем коснись пола, чтобы Рэн пошёл туда.';
    return;
  }
  // A small release drift off the latch must not send Ren behind the case.
  const id = hit(g, p, aim === 'magnet') ?? (hitsCase(g, origin, screen, camera.s) ? 'case' : undefined);
  if (aim === 'blink') {
    if (g.blink(floor(p))) aim = '';
  } else if (aim === 'magnet') {
    if (id && g.use(id, true)) aim = '';
    else if (!id) g.note('Наведи магнит на металл');
  } else if (g.inReceiving) {
    if (id) fixtures[id].activate(g, paused);
    else g.go(floor(p), paused);
  } else if (!paused && (pressedCard || hitsCard(g, p))) {
    g.requestTheft();
  } else if (id) {
    fixtures[id].activate(g, paused);
    if (g.outcome) finish();
  } else {
    const cell = floor(p);
    const q = doorwayStep(g, cell, p, screen, camera.s, paused) ?? cell;
    // At overview scale Ren's tap-to-stop radius can span a walkable cell
    // behind the load. Keep that cell usable for changing course mid-step.
    if (
      g.route.length &&
      !paused &&
      dist(p, screen(g.pos, 1 + g.platformHeight)) < 17 &&
      !vaultFloor(g, q) &&
      !hitsCart(p, screen(g.cart), camera.s, true)
    )
      g.stop();
    else g.go(q, paused);
  }
  sync();
}
const touches = new Map<number, Point>();
let origin = pt(0, 0),
  pressedCard = false,
  moved = false,
  drag = false;
let throwing = false,
  throwAt: Point | undefined;
function at(e: PointerEvent) {
  return pt(e.clientX, e.clientY);
}
canvas.onpointerdown = (e) => {
  if (g.doorProgress < 1 || g.changingFloor) return;
  dirty = true;
  const p = at(e);
  canvas.setPointerCapture(e.pointerId);
  touches.set(e.pointerId, p);
  origin = p;
  moved = touches.size > 1;
  // Retain the intended target even if the guard turns or puts the card
  // back between pointerdown and pointerup. Never fall through to the floor.
  pressedCard = !g.inRelay && !moved && !aim && !paused && hitsCard(g, p);
  throwAt = undefined;
  throwing =
    !pressedCard &&
    !moved &&
    !aim &&
    !paused &&
    g.canThrow &&
    dist(p, screen(g.pos, 1)) < Math.max(18, 96 * camera.s);
  drag =
    !g.inRelay && !pressedCard &&
    !throwing &&
    !moved &&
    !aim &&
    g.started &&
    !g.outcome &&
    hit(g, p, false, true) === 'cart';
};
canvas.onpointermove = (e) => {
  const old = touches.get(e.pointerId),
    p = at(e);
  if (!old || (!moved && dist(p, origin) < 7)) return;
  dirty = true;
  moved = true;
  touches.set(e.pointerId, p);
  if (touches.size === 2) {
    const other = [...touches.entries()].find(([id]) => id !== e.pointerId)![1];
    const middle = (a: Point) => pt((a.x + other.x) / 2, (a.y + other.y) / 2);
    zoomTo((camera.zoom * dist(p, other)) / Math.max(1, dist(old, other)), middle(old), middle(p));
  } else if (throwing) throwAt = floor(p);
  else if (!drag) camera.pan(p.x - old.x, p.y - old.y);
};
canvas.onpointerup = (e) => {
  if (!touches.delete(e.pointerId)) return;
  dirty = true;
  const p = at(e);
  if (!moved) tap(p);
  else if (throwing && !paused && g.canThrow && dist(p, origin) > 15 && dist(p, screen(g.pos, 1)) > 17) {
    g.throwBolt(floor(p));
    sync();
  } else if (drag && Math.abs(p.x - origin.x) > 16) {
    fixtures.cart.activate(g, paused, p.x > origin.x ? 1 : -1);
    sync();
  }
  throwing = false;
  throwAt = undefined;
};
canvas.onpointercancel = (e) => {
  dirty = true;
  touches.delete(e.pointerId);
  drag = false;
  throwing = false;
  throwAt = undefined;
  moved = true;
};
function zoomTo(z: number, from?: Point, to?: Point) {
  dirty = true;
  const before = camera.zoom > 1.02;
  camera.scale(z, from, to);
  const enlarged = camera.zoom > 1.02;
  if (before === enlarged && $('zoom').hasAttribute('aria-pressed')) return;
  $('zoom').innerHTML = svg(enlarged ? 'minus' : 'zoom');
  $('zoom').setAttribute('aria-label', enlarged ? 'Весь склад' : 'Приблизить склад');
  press($('zoom'), enlarged);
}
canvas.onwheel = (e) => {
  e.preventDefault();
  zoomTo(camera.zoom * Math.exp(-e.deltaY * 0.002), pt(e.clientX, e.clientY));
};
$('zoom').onclick = () => zoomTo(camera.zoom > 1.02 ? 1 : 1.55);
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  // Paused plans still redraw on gestures, camera changes and resizes.
  if (!dirty && (paused || dialog.open || g.outcome)) {
    requestAnimationFrame(frame);
    return;
  }
  if (g.started && !paused && !g.outcome && !dialog.open && !document.hidden) {
    const inside = g.inReceiving, below = g.inRelay;
    const progress = g.doorBlend;
    g.advanceFrame(dt * pace);
    if (camera.zoom > 1 && (inside !== g.inReceiving || progress < 1)) {
      const remaining = inside === g.inReceiving ? 1 - progress : 1;
      zoomTo(1 + (camera.zoom - 1) * (1 - g.doorBlend) / remaining);
    }
    if (inside !== g.inReceiving || below !== g.inRelay) {
      aim = '';
      moved = true;
      drag = throwing = false;
      throwAt = undefined;
    }
    if (g.outcome) finish();
  }
  motor(g.movingLift && !paused && !dialog.open);
  for (const s of g.audio) {
    if (g.inReceiving && !['step', 'alarm', 'siren', 'dispatch', 'coin', 'impact', 'vent', 'terminal', 'cart', 'power'].includes(s)) continue;
    s === 'step' ? step(g.changingFloor || g.inRelay || g.pos.y === 5, !g.changingFloor && (g.quiet || g.inRelay)) : cue(s);
  }
  g.audio.length = 0;
  if ((g.departing || g.changingFloor) && camera.zoom > 1 && !paused)
    zoomTo(Math.max(1, camera.zoom - dt * 2.35));
  const hint = lesson.update(
    g,
    guide && !g.localChase && g.warehouseControls && !g.locked && !g.alarm && !paused && !aim && !throwAt,
  );
  sync(hint);
  const pressed = touches.size === 1 && !moved && !aim ? hit(g, origin) : undefined;
  draw(g, now, pressed === 'rail' || pressed === 'tunnel' ? pressed : g.focus, aim, previous, throwAt, hint);
  dirty = false;
  requestAnimationFrame(frame);
}
reset(false);
window.addEventListener('pageshow', (event) => {
  if (event.persisted && (!g.started || g.outcome)) reset(false);
});
preload()
  .then(() => {
    ready = true;
    const params = new URLSearchParams(location.search);
    if (params.get('vent') === '1') reset(true,'vent');
    else if (params.get('descent') === '1') reset(true,'descent');
    $('start').disabled = $('map').disabled = false;
    const observer = new ResizeObserver(() => {
      resize();
      dirty = true;
    });
    for (const element of [
      canvas,
      $('stage'),
      document.querySelector('header')!,
      document.querySelector('footer')!,
    ])
      observer.observe(element);
    requestAnimationFrame(frame);
  })
  .catch((err) => {
    console.error(err);
    $('toast').textContent = 'Не удалось загрузить сцену. Обнови страницу.';
  });
