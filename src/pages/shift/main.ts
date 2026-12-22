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
  relayDepth,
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
import { camera, draw, floor, hit, hitsCard, relayHit, preload, resize, screen } from './view';
import { toggleSound, step, cue, motor } from './sound';

const $ = (id: string) => document.getElementById(id) as HTMLButtonElement;
const canvas = document.querySelector('canvas')!,
  dialog = document.querySelector('dialog')!;
const describe: Record<Item, string> = {
  barrel: 'На полу следы от обода. Будет слышен скрежет',
  service: 'Вниз ведёт лестница',
  rail: 'С кейсом придётся шумно перебросить его',
  tunnel: 'Внутри можно затаиться и развернуться',
  door: 'Открывает путь к кейсу. Охранник проверяет открытую дверь',
  case: 'Коснись кейса, чтобы забрать его',
  cart: 'Свайп по грузу или тап по основанию. Грохот скроет шум на 5 с',
  light: 'Выключи свет. Охранник будет видеть хуже и пойдёт к щитку',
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
const key = 'megatower.shift.1';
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
  runs = JSON.parse(localStorage.getItem(key) ?? '[]');
  guide = localStorage.getItem(key + '.guide') !== 'false';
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
function reset(start: boolean) {
  const { loadout, armored } = readKit();
  dialog.close();
  paused = false;
  aim = '';
  signature = '';
  const wasPlaying = g?.started;
  g = new Game(loadout, armored);
  if (start) g.boardLift();
  lesson = new Guide(new Set(runs.flatMap((r) => r.used)));
  if (!start || wasPlaying) zoomTo(1);
  $('setup').classList.toggle(
    'equipped',
    controls.some((id) => loadout.includes(id)),
  );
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
  dialog.classList.remove('hit');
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
  modal('Как забрать К-17');
  $(
    'body',
  ).innerHTML = `<p><b>Коснись пола, чтобы идти.</b> Выбирай момент сам. Рэн огибает препятствия, но не избегает взгляда охранника.</p>
 <p><b>Коснись предмета один раз.</b> Рэн подойдёт и воспользуется им. Дверь 09 ведёт в хранилище. Остерегайся красных лучей. Вернись с кейсом в лифт. Присмотрись к движению ручек, защёлок и рычагов. Янтарный свет отмечает цель.</p>
 <p>В шкафу можно спрятаться. Щиток гасит свет и отвлекает охранника. На паузе можно задать путь несколькими касаниями. Щипок меняет масштаб, свайп двигает камеру.</p>
 <p><b>Гайка для отвлечения.</b> Когда Рэн стоит, проведи от него к свободной точке на полу. Отпусти палец, чтобы бросить, или верни его к Рэну для отмены. На вылазку есть одна гайка. Охранник может пойти на звон после удара.</p>
 <p><b>Охрана К-17.</b> Красные лучи блокируют эвакуацию, если их пересечь. У датчиков отдельное питание. Отключение света их не остановит.</p>
 <p><b>Компьютер.</b> Диагностика отключит лазеры на 8 секунд. Когда отсчёт закончится, система проверит подставку. Если К-17 пропал, охранник пойдёт к лифту. Его можно отвлечь. Если кейс остался на месте, лучи включатся снова. Уйди из периметра до этого момента, чтобы избежать тревоги.</p>
 <p><b>Кейс.</b> Остановись и нажми «Положить». Тап по К-17 вернёт его в руки, если успеешь раньше охранника. Заметив кейс на полу, он отнесёт его обратно в хранилище.</p>
 <p><b>Дверь 09.</b> Коснись створки с номером 09, чтобы открыть или закрыть дверь. Она сдвигается влево. Тап по порогу или полу за ним ведёт через открытый проём. Заметив открытую дверь, охранник заглянет внутрь и закроет её за собой.</p>
 <p><b>Перила.</b> Рэн перебросит кейс и прыгнет следом. Нажми «Остаться», чтобы пропустить прыжок. Тихий шаг приглушает приземление Рэна, но удар кейса всё равно слышен. Задержи палец на перилах, чтобы увидеть радиус шума. Сдвинь палец в сторону для отмены.</p>
 <p><b>Лаз.</b> В пути нажми «Затаиться», чтобы переждать патруль под стеллажом. Можно выползти вперёд или вернуться. С кейсом Рэн ползёт дольше, а металл скребёт по полу.</p>
 <p>«Только подойти» оставит маршрут без действия. «Стоп» отменяет подход и действие. Дверь 09 открывается с обеих сторон. Низкие жёлтые перила пропускают магнит и скачок.</p>
 <p><b>Пока шкала жёлтая, можно проскочить в обычном темпе.</b> Когда охранник опознает Рэна и начнёт целиться, шкала станет красной. Чтобы развернуться, коснись пола за спиной Рэна. Потеряв тебя из виду, охранник обычно останавливается на 3,7 с для доклада по рации. Если он заметил, как ты направился к лазу, то проверит другой выход. Не подходи вплотную. На паузе можно обдумать ход.</p>
 <p><b>Последний шанс.</b> Один раз за вылазку имплант автоматически сорвёт прицел до тревоги. Пока Рэн полупрозрачный, охранник его не видит, но слышит шум. За 1,2 с уйди за укрытие. Этот срыв не засчитывается как обнаружение. Броня остаётся на случай попадания.</p>
 <p><b>Оранжевый сектор — взгляд охранника.</b> Металлический рельс выдаёт шаги. Включи «Тихо» или отвлеки патруль. Красный луч показывает, куда целится охранник. Высокий груз закрывает Рэна целиком. За низким укрытием нужно присесть кнопкой «Тихо». Одно попадание смертельно. Броня выдержит один выстрел. При проверке пропавшего груза охранник поспешит к лифту.</p>
 <p><b>Карта доступа.</b> Включи «Тихо» и подкрадись со спины. Когда над охранником появится рука, коснись её, самого охранника или пропуска. Крестик отменяет кражу. Рэн может сделать последний шаг сам и дождаться, пока охранник вернёт карту на пояс. Если охранник уйдёт или обернётся, кража отменится. Дай ему отойти и коснись двери 09. Считыватель откроет проход и отключит датчики К-17. При блокировке охраной карта не поможет.</p>
 <p><b>Грузовая платформа.</b> Тап по основанию толкает тележку, по грузу выбирает пол за ним. Свайп по грузу задаёт направление толчка. На 5 с грохот заглушит шаги и скрежет поблизости. Охранник может пойти на звук. Чтобы скрыться за грузом на платформе, включи «Тихо». <b>Шкаф</b> спрячет Рэна, если охранник не видел, как он вошёл. Коснись сцены, чтобы выйти. Тап по полу сразу задаст маршрут.</p>
 <p><b>Магнит</b> притягивает кейс и платформу, открывает дверь. <b>Скачок</b> переносит в подсвеченную точку. <b>Оптика</b> показывает, куда пойдёт охранник за 8 с, если его не отвлечь.</p>`;
  const toggle = button('body', guide ? 'Скрыть подсказки на складе' : 'Показать подсказки на складе', () => {
    setGuide(!guide);
    dismiss();
  });
  $('body').prepend(toggle);
  button('actions', 'Понятно', dismiss, 'primary');
};
function finish() {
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
  modal(r.won ? (r.seen ? 'Груз доставлен' : 'Чистая работа') : 'Рэн пойман');
  if (!r.won && g.fired?.t === g.time) dialog.classList.add('hit');
  const stars = Number(r.cargo) + Number(r.won) + Number(r.won && !r.seen);
  $('body').innerHTML =
    '<div class="stars">' +
    '★'.repeat(stars) +
    '☆'.repeat(3 - stars) +
    '</div><p>' +
    (r.won
      ? 'Кейс доставлен.'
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
  if (!paused && !aim) g.requestTheft();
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
    !!g.bolt,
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
  key += [
    g.doorLocked,
    !!g.diagnosticLeft,
    g.hasCard,
    g.behindGuard,
    g.canPrepareTheft,
    g.preparingTheft,
    g.cardCheck > 0,
    g.guardingHatch,
    g.mode,
    g.inBeam,
    g.approachingHatch,
    g.inRelay,
    g.relayOrder,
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
        ? g.relayOrder === 'button'
          ? 'К панели К-17'
          : 'К лестнице'
        : g.queued
        ? names[g.queued.id] + ' · ' + g.queued.label
        : g.focus
        ? names[g.focus]
        : g.leavingLocker
        ? 'Выйти из шкафа'
        : g.hidden
        ? 'Тап по сцене запланирует выход'
        : 'Касания пола добавляют точки пути',
    );
    if (g.route.length || g.queued || g.leavingLocker || g.preparingTheft)
      button('context', 'Сбросить', () => g.stop());
    button('context', 'Заново', () => reset(false));
    return;
  }
  if (g.departing) {
    text('Спуск на лифте', 'К-17 у Рэна');
    return;
  }
  if (g.transit?.id === 'service') {
    text(names.service, g.transit.up ? 'Рэн поднимается на склад' : 'Рэн спускается под пол');
    return;
  }
  if (g.inRelay) {
    text(
      'B1 · Релейная',
      g.guardingHatch || g.approachingHatch
        ? g.status
        : g.sees(fixed.service)
        ? g.doorLocked
          ? 'Дверь 09 заблокирована. Люк под наблюдением'
          : 'Охранник смотрит на выход'
        : g.doorLocked
        ? 'Дверь 09 заблокирована'
        : g.relayOrder === 'exit'
        ? 'К лестнице'
        : g.relayOrder === 'button'
        ? 'К панели К-17'
        : g.security === 'off'
        ? 'По лестнице наверх'
        : 'Питание датчиков К-17 включено',
    );
    if (g.route.length) button('context', 'Стоп', () => g.stop());
    else if (g.security === 'off') button('context', 'На склад', () => g.operateRelay('exit'), 'primary');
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
  if (g.alarm) {
    text('Тревога К-17', 'Датчики выдали твою позицию');
    button('context', 'Заново', () => reset(true));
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
      names[g.transit.id],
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
    text(gear[aim], aim === 'blink' ? 'Коснись подсвеченного места' : 'Выбери дверь, кейс или платформу');
    cancel();
    return;
  }
  if ((g.behindGuard || g.canPrepareTheft) && !g.focus) {
    text(
      'Карта доступа',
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
    if (id === 'computer' && (g.diagnosticLeft || (reading && !g.caseProtected))) {
      text(g.diagnosticLeft ? 'Диагностика К-17' : 'Накладная К-17', g.dispatchReport);
      return;
    }
    if (id === 'door' && g.doorLocked) {
      text(names.door, 'Заблокирована охраной');
      return;
    }
    text(
      names[id],
      id === 'computer' && !g.caseProtected
        ? 'Состояние груза К-17'
        : id === 'door' && g.canScanCard
        ? 'Карта отключит датчики К-17'
        : id === 'door' && g.open
        ? g.sensorsArmed && guide
          ? 'Открыто. Датчики активны'
          : 'Открыто. Тап по полу — идти'
        : id === 'case' && g.caseBehindDoor
        ? g.doorLocked
          ? 'Дверь 09 заблокирована. Путь через перила'
          : 'Хранилище закрыто'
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
      else if (!g.doorLocked)
        button(
          'context',
          g.canScanCard ? 'Приложить карту' : 'Открыть дверь 09',
          () => {
            g.interact('door');
          },
          'primary',
        );
    } else if (!g.near(id))
      button(
        'context',
        g.action(id),
        () => {
          g.interact(id);
        },
        'primary',
      );
    else if (id === 'cart') {
      for (const d of [-1, 1] as const) {
        const b = button('context', d < 0 ? '↖' : '↘', () => g.interact('cart', false, d), 'primary');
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
      g.bolt ? 'Коснись пола или выбери предмет' : 'Свайп от Рэна — бросить гайку · 1',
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
  put('timer', fmt(countdown || seconds(g.time)));
  timer.classList.toggle('diagnostic', !!countdown);
  timer.classList.toggle('ending', countdown > 0 && countdown <= 3);
  if (countdown) timer.style.setProperty('--left', String(g.diagnosticLeft / diagnosticDuration));
  if (g.started && $('quiet').disabled !== g.departing) $('quiet').disabled = g.departing;
  put(
    'objective',
    g.inRelay
      ? g.security === 'off'
        ? 'Вернись на склад'
        : 'Отключи датчики К-17'
      : g.departing
      ? 'Покидаем склад'
      : g.alarm
      ? 'Лифт заблокирован'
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
  const steal =
    !paused && !aim && !g.locked && (g.canPrepareTheft || g.preparingTheft)
      ? camera.theftPrompt(screen(g.guard), screen(g.pos), g.detected > 0 || g.mode !== 'patrol')
      : undefined;
  visible('steal', !!steal);
  if (steal) {
    stealButton.style.translate = `${steal.left}px ${steal.top}px`;
    stealButton.classList.toggle('side', steal.side);
    stealButton.classList.toggle('cancel', g.preparingTheft);
    const label = g.preparingTheft ? 'Отменить кражу' : 'Украсть карту';
    if (stealButton.getAttribute('aria-label') !== label) stealButton.setAttribute('aria-label', label);
  }
  put(
    'toast',
    !ready
      ? 'Прибытие на склад…'
      : g.time < g.until &&
        !(g.focus === 'case' && g.caseBehindDoor && g.entryHintUntil > g.time && !g.danger)
      ? g.msg
      : previous && !g.started
      ? 'Прошлый путь отмечен сиреневым'
      : '',
  );
  visible('drop', g.canDrop && !paused && !aim);
  visible('toast', !steal && (!g.danger || g.mode === 'aim'));
  const cloaked = g.cloakLeft > 0 && !g.locked;
  visible('warning', g.danger || cloaked);
  if (g.danger || cloaked) {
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
    put('pace', paused ? 'Пауза' : cloaked ? 'Прицел сбит. Уйди за укрытие' : instruction);
  }
  visible(
    'intel',
    g.started &&
      g.warehouseControls &&
      !g.departing &&
      !g.danger &&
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
      !g.warehouseControls ||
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
  if (g.locked || g.changingFloor) return;
  if (g.inRelay) {
    const action = relayHit(p);
    if (action) g.operateRelay(action, paused);
    else g.go(floor(p, -relayDepth), paused);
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
  } else if (!paused && (pressedCard || hitsCard(g, p))) {
    g.requestTheft();
  } else if (id) {
    g.interact(id, paused);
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
  dirty = true;
  const p = at(e);
  canvas.setPointerCapture(e.pointerId);
  touches.set(e.pointerId, p);
  origin = p;
  moved = touches.size > 1;
  // Retain the intended target even if the guard turns or puts the card
  // back between pointerdown and pointerup. Never fall through to the floor.
  pressedCard = !moved && !aim && !paused && hitsCard(g, p);
  throwAt = undefined;
  throwing =
    !pressedCard &&
    !moved &&
    !aim &&
    !paused &&
    g.canThrow &&
    dist(p, screen(g.pos, 1)) < Math.max(18, 96 * camera.s);
  drag =
    !pressedCard &&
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
    g.interact('cart', paused, p.x > origin.x ? 1 : -1);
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
    g.advanceFrame(dt * pace);
    if (g.outcome) finish();
  }
  motor(g.movingLift && !paused && !dialog.open);
  for (const s of g.audio)
    s === 'step' ? step(g.changingFloor || g.pos.y === 5, !g.changingFloor && g.quiet) : cue(s);
  g.audio.length = 0;
  if ((g.departing || g.changingFloor) && camera.zoom > 1 && !paused)
    zoomTo(Math.max(1, camera.zoom - dt * 2.35));
  const hint = lesson.update(
    g,
    guide && g.warehouseControls && !g.locked && !g.alarm && !paused && !aim && !throwAt,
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
    $('start').disabled = false;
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
