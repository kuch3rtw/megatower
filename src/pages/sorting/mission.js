import { channel, freightFrame, deliveryTime, vaultEntry, reader, pickup, scanEnd, pickupStart } from './freight.js';
import { sightCells } from '../../shared/ren/sight-cells';
import { PostGuard, PatrolRoute, driveNoise, stepNoise } from '../../entities/shift';
const directions = [{x:-1,y:0}, {x:0,y:-1}, {x:1,y:0}, {x:0,y:1}];
import { railTarget, sortingCamera } from './areas.js';
import { createRenControls } from '../../shared/ren/controls';
import { approachWalk, createWalkHold, walkHoldLabel } from '../../shared/ren/walk-hold';
import { roomGesture, wheelFactor } from '../../shared/ren/room-gesture.ts';
// One simulation per page or test, no campaign persistence.
export function createMission(document, m, { gridRoute, cellKey, walkStep, WalkMemory, walkPrefix, joinWalk }, icons, runner, deck, menu) {
  const c = document.querySelector('canvas'), g = c.getContext('2d');
  const kinds = ['door', 'vent', 'rail'],
    proj = ([x, y]) => [(x - y) * Math.SQRT1_2, ((x + y) * Math.SQRT1_2) / 2],
    mix = (a, b, t) => a + (b - a) * t,
    cap = (t) => Math.max(0, Math.min(1, t)),
    ease = (t) => cap(t) ** 2 * (3 - 2 * cap(t));
  function grid(rooms) {
    let set = new Set();
    for (let [x, u, y, v] of rooms)
      for (let i = x; i <= u; i++) for (let j = y; j <= v; j++) set.add([i, j].join());
    return set;
  }
  function walk(set, a, b, forbid, links = []) {
    const blocked = new Set(forbid);
    const steps = gridRoute({x:a[0], y:a[1]}, directions,
      p => p.x === b[0] && p.y === b[1],
      (from, to) => {
        const k = cellKey(to);
        if (!set.has(k) || blocked.has(k)) return false;
        const v = cellKey(from);
        return !links.some(([l, r]) =>
          (l.join() === v && r.join() === k) || (r.join() === v && l.join() === k));
      });
    if (!steps) throw Error('Нет пути ' + a + ' → ' + b);
    // The mission draws its preview from the starting cell.
    return [a, ...steps.map(({x,y}) => [x,y])];
  }
  function stroke(path, col, w, dash = []) {
    g.beginPath();
    path.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.strokeStyle = col;
    g.lineWidth = w;
    g.setLineDash(dash);
    g.stroke();
    g.setLineDash([]);
  }
  function dot(x, y, r, fill, border = '#082538') {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = border;
    g.lineWidth = r * 0.16;
    g.stroke();
  }

  const circuits = [
    [
      [1, 2],
      [6, 2],
      [6, 5],
      [3, 5],
      [6, 5],
      [6, 2],
      [1, 2]
    ],
    [
      [-2, -6],
      [-2, -8],
      [1, -8],
      [1, -7],
      [1, -8],
      [-2, -8],
      [-2, -6]
    ]
  ];
  const fixtures = [
    [...m.boxes, [...m.switch, 1]],
    [...m.stock, [...m.pc, 1], [...m.key, 1]]
  ];
  let dark = false, patrols, posts;
  function resetPatrols() {
    patrols = circuits.map((pts,i) => {
      const stops = pts.slice(1).map((cell,j) => {
        const [x,y] = pts[j+2] ?? pts[1];
        return {p:point(cell), face:Math.atan2(x-cell[0],y-cell[1]), wait:.72};
      });
      // Keep the original offset of each round at the start of the operation.
      const route = new PatrolRoute(stops,1.15);
      const guard = new PostGuard(point(pts[i]), Math.PI/2, 0, route);
      guard.walkTo(stops[i].p, i ? 4.1-2/route.speed-stops[0].wait : 2);
      guard.step = i;
      return guard;
    });
    posts = [A,B].map((floor,i) => {
      const blocked = new Set(fixtures[i].map(([x,y])=>[x,y].join()));
      const open = p => floor.has(cellKey(p)) && !blocked.has(cellKey(p)) &&
        (i === 1 || !shieldCells().includes(cellKey(p)));
      return {
        tiles: Array.from(floor, key => point(key.split(',').map(Number))),
        open,
        next: (from,to) => gridRoute(from,directions,p=>cellKey(p)===cellKey(to),(_,p)=>open(p))?.[0],
        clear(from,to,quiet) {
          const dx=to.x-from.x, dy=to.y-from.y, distance=Math.hypot(dx,dy);
          return rayLength(i,pair(from),Math.atan2(dy,dx),blocks(i),quiet,distance) >= distance;
        }
      };
    });
  }

  function blocks(i) {
    return i ? fixtures[i] : [...fixtures[i], [7, cart, 2]];
  }
  function rayLength(i, h, a, items, low, range) {
    const dx = Math.cos(a) || 1e-8,
      dy = Math.sin(a) || 1e-8;
    let far = range;
    for (let [x, y, height] of items) {
      if (height < 2 && !low) continue;
      const l = (x - 0.48 - h[0]) / dx,
        r = (x + 0.48 - h[0]) / dx,
        u = (y - 0.48 - h[1]) / dy,
        d = (y + 0.48 - h[1]) / dy;
      const from = Math.max(Math.min(l, r), Math.min(u, d));
      if (from >= 0 && from < far && from <= Math.min(Math.max(l, r), Math.max(u, d))) far = from;
    }
    for (let d=.04; d<far; d+=.055)
      if (!inside(h[0]+dx*d,h[1]+dy*d,i)) return d-.025;
    return far;
  }
  function inside(x, y, i) {
    return (i ? B : A).has(Math.round(x) + ',' + Math.round(y));
  }
  function hear(i,source,radius,reason) {
    if (patrols[i].listen(posts[i],point(source),radius,time)) note(reason);
  }
  function security(dt) {
    visible = false;
    for (const [i,guard] of patrols.entries()) {
      const event = guard.tick(posts[i],dt,{
        pos:point(pos), quiet:low, exposed:!hidden() && !inShaft() && inside(...pos,i)
      });
      visible ||= guard.visible;
      if (event === 'identified') {
        seenOnce = true;
        note('Охрана заметила Рэна');
      } else if (event === 'escaped') note('Ты оторвался. Можно продолжать');
      else if (event === 'caught') {
        steps = [];
        memory.clear();
        cancelInput();
        stage('caught');
        run = false;
        break;
      }
    }
  }
  function threat() {
    const guard = patrols.find(p=>p.visible || p.pursuit?.grip) ?? patrols[zone];
    if (guard.pursuit) return guard.pursuit.grip ? 'Захват' : guard.pursuit.lost ? 'Ищет Рэна' : 'Погоня';
    if (guard.visible) return 'На виду';
    if (guard.sound) return 'Проверяет шум';
    return '';
  }
  function visibleCells(i) {
    const post = posts[i];
    return sightCells(post.tiles, [patrols[i]], post.open,
      (guard,p) => guard.seesPoint(post,p,low),
      guard => !!(guard.pursuit && !guard.pursuit.lost));
  }
  const A = grid(m.room),
    B = grid(m.store),
    G = grid(m.bridge),
    floor = new Set([...A, ...G, ...B]),
    hole = [4, 4],
    same = (a, b) => String(a) == String(b);
  const rail = railTarget(m);
  const camera = sortingCamera(m, proj, A, B, G);
  let pos,
    steps,
    low,
    cart,
    end,
    time,
    run,
    topView = false,
    wide = false,
    heading,
    visible,
    loc,
    zone;
  let message = '', messageUntil, panel, muted = false, viewport, startTime;
  const note = text => { message = text; messageUntil = time + 3.5; };
  const hidden = () => same(pos, hole);
  function reset() {
    camera.reset(0);
    initJob();
    pos = m.lift;
    steps = [];
    low = false;
    cart = end = 3;
    time = 0;
    run = true;
    heading = Math.PI;
    runner?.reset();
    dark = visible = false;
    resetPatrols();
    memory.clear();
    message = '';
    cancelInput();
    zone = 0;
  }
  function shieldCells() {
    return cart === end ? ['7,'+end] : ['7,3','7,4','7,5'];
  }
  function path(a, b, allow, avoid) {
    const blocked = fixtures.flat().map(v=>v.slice(0,2).join());
    blocked.push(...shieldCells());
    if (avoid) blocked.push(avoid.join());
    if (allow || same(b, hole)) blocked.splice(blocked.indexOf('4,4'), 1);
    return walk(floor, a, b, blocked, [
      [
        [2, -1],
        [2, -2]
      ],
      [
        [2, -4],
        [2, -5]
      ]
    ]);
  }
  const point = ([x,y]) => ({x,y});
  const memory = new WalkMemory(point);
  const pair = ({x,y}) => [x,y];
  const inShaft = () => steps.length && steps[0][0] !== pos[0] && steps[0][1] !== pos[1];
  const inTransit = () => intercepting() || inShaft() || (pos[1] === m.rail[0][1] &&
    pos[0] > Math.min(...m.rail.map(p=>p[0])) && pos[0] < Math.max(...m.rail.map(p=>p[0])));

  // Validate a replacement before discarding the active or interrupted walk.
  // Route search starts on the grid, but Ren stays at his exact position.
  function prefix() {
    const keep = walkPrefix(point(pos), steps.map(point), !run && memory.owns(steps)).map(pair);
    if (steps.length || !keep.length) return keep;
    const [nearest] = keep;
    // If the shield moved onto this endpoint after the stop, back out
    // along the same edge instead of stepping through the shield.
    if (!shieldCells().includes(nearest.join())) return [nearest];
    const other = pos.map((v,i)=>nearest[i]+Math.sign(v-nearest[i]));
    return [other];
  }
  function plan(points, allow=false, avoid) {
    if (inTransit()) return;
    const keep = prefix();
    let a = keep.at(-1) ?? pos;
    const leg = [];
    try {
      for (const b of points) {
        if (m.vent.some(v=>same(v,a)) && m.vent.some(v=>same(v,b)) && !same(a,b)) leg.push(b);
        else leg.push(...path(a,b,allow,avoid).slice(1));
        a = b;
      }
    } catch { return; }
    return joinWalk(point(pos), keep.map(point), leg.map(point), !run).map(pair);
  }
  function follow(route, ordinary) {
    steps = route;
    if (ordinary) memory.start(route);
    else memory.clear();
    task = '';
    painted = '';
    note('');
  }
  function moveTo(points, allow=false) {
    const route = plan(points,allow);
    if (!route) {
      note('Проход занят. Выбери свободную клетку рядом.');
      return false;
    }
    follow(route,points.length===1 && !allow);
    return true;
  }
  function resume() {
    const route = memory.resume(point(pos), (a,b) => {
      try { return path(pair(a),pair(b),false).slice(1).map(point); }
      catch { return undefined; }
    });
    if (route) { steps = route; note(''); }
    else note('Проход закрыт. Выбери другой путь.');
  }
  const ren = createRenControls({
    get moving() { return steps.length > 0; },
    get canResume() { return memory.canResume; },
    get quiet() { return low; },
    allows(command) {
      if (finished() || inTransit()) return false;
      if (command === 'resume') return run && !hidden();
      if (command === 'toggle' || command === 'self') return !hidden();
      return true;
    },
    move(to,route) {
      if (route) follow(route.map(pair),true);
      else moveTo([pair(to)]);
    },
    stop() {
      const saved = memory.interrupt(steps, !!task, () => {
        steps = [];
        task = '';
        painted = '';
      });
      note(saved ? 'Путь сохранён' : 'Рэн остановился.');
    },
    resume,
    cancel() { memory.clear(); note('Путь отменён'); },
    toggle() { low = !low; },
    interact: order,
  });
  let job, elapsed, task, branch, seenOnce, painted;
  const intercepting = () => job === 'transfer' && branch === 'scanner';
  const scannerReady = () => job === 'hold' && (staff.state === 'noise' || staff.state === 'fix');
  const consoleCell = [pickup[0], pickup[1]+1];
  const finished = () => job === 'done' || job === 'caught';
  function stage(next) {
    job = next;
    elapsed = 0;
    task = '';
    painted = '';
    note('');
  }
  let staff, regular, number, noise, ac;
  const chair = [4, 8];
  function resetStaff() {
    staff = { p: chair, way: [], state: 'sit', clock: 0, walk: 0, face: 2 };
    regular = -1;
    number = 0;
    noise = false;
  }
  function staffState(state) {
    staff.state = state;
    staff.clock = 0;
    painted = '';
  }
  function sound() {
    if (noise || !['intro', 'incoming', 'hold'].includes(job) || zone) return;
    noise = true;
    hear(0,[6,end],driveNoise,'Патрульный услышал привод');
    if (staff.state === 'sit') staffState('rise');
    else if (staff.state === 'inspect' || staff.state === 'check') sendWorker('noise');
    if (muted) return;
    try {
      ac = ac || new AudioContext();
      ac.resume();
      for (let j = 0; j < 3; j++) {
        const o = ac.createOscillator(),
          v = ac.createGain(),
          start = ac.currentTime + j * 0.19;
        o.type = 'triangle';
        o.frequency.setValueAtTime(620 - j * 71, start);
        o.frequency.exponentialRampToValueAtTime(83, start + 0.09);
        v.gain.setValueAtTime(0.22, start);
        v.gain.exponentialRampToValueAtTime(0.001, start + 0.16);
        o.connect(v);
        v.connect(ac.destination);
        o.start(start);
        o.stop(start + 0.17);
      }
    } catch {}
  }
  function sendWorker(to) {
    const a = staff.p.map(Math.round);
    const dest = to === 'back' ? chair : to === 'noise' ? [6, end] : [5, 5];
    staff.way = path(a, dest, false);
    if (same(staff.p, a)) staff.way.shift();
    staffState(to);
  }
  function staffTick(dt) {
    const w = staff;
    w.clock += dt;
    if (w.state === 'rise' && w.clock > 0.48) sendWorker(noise ? 'noise' : 'check');
    if (w.way.length) {
      const [x, y] = w.p,
        [u, v] = w.way[0],
        d = Math.hypot(u - x, v - y),
        k = Math.min(1, (dt * 1.94) / (d || 1));
      w.face = u > x ? 1 : u < x ? 3 : v > y ? 0 : 2;
      w.walk += k * d;
      w.p = k === 1 ? w.way.shift() : [mix(x, u, k), mix(y, v, k)];
      if (!w.way.length) {
        if (w.state === 'back') {
          w.face = 2;
          staffState('sitdown');
        } else if (w.state === 'noise') {
          w.face = 1;
          staffState('fix');
        } else {
          w.face = 2;
          staffState('inspect');
        }
      }
    }
    if (w.state === 'inspect' && w.clock >= 1.15) {
      branch = 'vault';
      stage('transfer');
      sendWorker('back');
    }
    if (w.state === 'sitdown' && w.clock > 0.48) staffState('sit');
  }
  function worker(t, opacity) {
    const w = staff;
    g.save();
    g.globalAlpha = opacity;
    runner.operator(g, w, time, loc.s, dark);
    if (noise && ['noise', 'rise', 'fix'].includes(w.state)) {
      const [x, y] = proj([7, cart]);
      for (let i = 0; i < 2; i++) {
        const k = (time * 1.24 + i * 0.5) % 1;
        g.globalAlpha = (1 - t) * (1 - k);
        g.beginPath();
        g.arc(x, y - 1.54, 0.18 + 0.78 * k, -2.6, -0.5);
        g.strokeStyle = '#ffae52';
        g.lineWidth = 0.075;
        g.stroke();
      }
    }
    g.restore();
  }

  function initJob() {
    resetStaff();
    branch = '';
    seenOnce = false;
    startTime = undefined;
    stage('intro');
  }
  function startLoad() {
    startTime = time;
    stage('incoming');
  }
  function order(what) {
    if (what === 'scan' && !scannerReady()) return;
    if (what === 'take' && job !== 'vault') return;
    if (what === 'exit' && job !== 'carry') return;
    if (zone !== Number(what === 'take')) {
      note('Сначала вернись в нужное помещение.');
      return;
    }
    if (!camera.settled) return;
    const obj = what === 'exit' ? m.lift : what === 'scan' ? consoleCell : m.key;
    const [x, y] = obj;
    const targets =
      what !== 'take'
        ? [obj]
        : [
            [x, y + 1],
            [x - 1, y],
            [x + 1, y],
            [x, y - 1]
          ];
    const options = [];
    for (let q of targets) {
      if (!(zone ? B : A).has(q.join())) continue;
      const route = plan([q]);
      if (route) options.push(route);
    }
    options.sort((a, b) => a.length - b.length);
    if (!options.length) {
      note('Подойди с другой стороны.');
      return;
    }
    follow(options[0],false);
    task = what;
    note('Тап по Рэну остановит движение.');
    if (run) resolveTask();
  }
  function resolveTask() {
    if (steps.length) return;
    if (task === 'scan' && scannerReady() && same(pos,consoleCell)) {
      heading = Math.atan2(reader[0]-pos[0],reader[1]-pos[1]);
      branch = 'scanner';
      stage('transfer');
    } else if (task === 'take' && job === 'vault') {
      stage('carry');
    } else if (job === 'carry' && same(pos, m.lift)) {
      stage('done');
      run = false;
    }
  }
  function advance(dt) {
    elapsed += dt;
    if (job === 'incoming' && elapsed >= 4.5) {
      stage('hold');
      if (staff.state === 'sit') staffState('rise');
    }
    staffTick(dt);
    if (intercepting() && elapsed >= scanEnd) heading = Math.PI;
    if (job === 'transfer' && elapsed >= deliveryTime[branch]) {
      if (intercepting()) {
        stage('carry');
        sendWorker('back');
      } else stage('vault');
      regular = 0;
    }
    if (regular >= 0) {
      regular += dt;
      if (regular >= 12.5) {
        regular -= 12.5;
        number++;
      }
    }
    resolveTask();
  }
  function jobPanel() {
    const key = [
      job,
      task,
      zone,
      branch,
      seenOnce,
      noise,
      staff.state,
      regular < 0 ? -1 : regular < 4.1 ? 0 : regular < deliveryTime.district ? 1 : 2,
      number
    ].join();
    if (key !== painted) {
      painted = key;
      let code, title, desc, first, second;
      switch (job) {
        case 'intro':
          code = 'ЗАДАНИЕ   /   К-17';
          title = 'Первый в партии';
          desc = noise
            ? 'Оператор проверяет шум у щита. Можешь вызвать партию, когда будешь готов.'
            : 'Рэн, первым придёт К‑17 без накладной. Отвлеки оператора заранее или забери жёлтый кейс из №09. Выход через лифт.';
          first = ['Встретить партию', startLoad];
          break;
        case 'incoming':
          code = 'К-17   /   ПРИЁМКА';
          title = 'Кейс на линии';
          desc = noise
            ? 'У щита гремит привод. Оператор отошёл от стола.'
            : 'Сканер считывает маркировку. Отправления без документов проверяет оператор в жёлтой каске.';
          break;
        case 'hold':
          code = 'К-17   /   НЕТ ДОКУМЕНТОВ';
          title = scannerReady()
            ? 'Сканер свободен'
            : staff.state === 'inspect'
              ? 'Ручная проверка'
              : 'Оператор встал из-за стола';
          desc = scannerReady()
            ? 'Оператор отвлечён. Нажми на сканер, чтобы перехватить К‑17.'
            : 'Оператор проверяет кейс у сканера. Если он отклонит груз, тот останется в №09.';
          if (!zone && scannerReady() && !task) first = ['Сканер', () => order('scan')];
          break;
        case 'transfer':
          code = 'К-17   /   СОРТИРОВКА';
          title = branch === 'vault' ? 'Отбракован · В №09' : 'Перехват К‑17';
          desc =
            branch === 'vault'
              ? 'Оператор отправил кейс в хранилище.'
              : 'Рэн запускает ленту и забирает кейс за сканером.';
          break;
        case 'vault':
          code = 'К-17   /   НА ХРАНЕНИИ';
          title = zone ? 'Приёмник №09' : 'Кейс в хранилище';
          desc = zone
            ? 'Кейс на приёмной тумбе. Нажми на него, когда будешь готов.'
            : 'Кейс останется за стеной. Найди путь внутрь. Спешить некуда.';
          if (zone && !task) first = ['Забрать кейс', () => order('take')];
          break;
        case 'carry':
          code = 'К-17   /   У РЭНА';
          title = 'Возвращение';
          desc = zone
            ? 'Выбери путь обратно в сортировочный зал. Можно уйти другим путём.'
            : 'Точка выхода — лифт, откуда ты пришёл. Нажми на площадку с жёлтыми стрелками.';
          if (!zone && !task) first = ['К лифту', () => order('exit')];
          break;
        case 'caught':
          code = 'ЗАДЕРЖАН';
          title = 'Рэна задержали';
          desc = 'Патрульный догнал и удержал Рэна.';
          first = ['Ещё раз', reset];
          break;
        case 'done':
          code = 'СМЕНА ЗАВЕРШЕНА';
          title = 'Кейс у тебя';
          desc =
            (branch === 'scanner' ? 'Ты перехватил К‑17 на сортировке. ' : 'Ты вынес К‑17 из хранилища. ') +
            (seenOnce ? 'Охрана заметила Рэна.' : 'Охрана тебя не заметила.');
          first = ['Ещё раз', reset];
          break;
      }
      if (!noise && !zone && ['intro', 'incoming', 'hold'].includes(job)) second = ['Шум у щита', sound];
      const auto = regular >= 0 && !finished();
      const flow = auto
        ? 'М-' +
          (24 + number) +
          '  ·  ' +
          (regular < 4.1 ? 'Автопроверка' : regular < deliveryTime.district ? 'В район 12' : 'Доставлено в район 12')
        : job === 'intro'
          ? 'Линия 01  ·  Ожидание'
          : finished()
            ? 'Смена завершена'
            : noise
              ? 'Оператор проверяет привод'
              : job === 'hold'
                ? 'Оператор у линии'
                : 'К-17  ·  Первая посылка';
      panel = {code, title, desc, first, second, flow};
    }
    return panel;
  }

  function hud() {
    const {dx,dy,zoom} = camera.manual;
    return {
      selecting: selecting() ? walkHoldLabel(!!aim) : '',
      canResume: memory.canResume, canStop: !inTransit(),
      threat:threat(), finished:finished(), panel:jobPanel(), job, message:time < messageUntil ? message : '', low, dark, paused:!run, muted,
      time:startTime === undefined ? 0 : Math.floor(time-startTime), zone:camera.weight(1)>.5 ? 1 : 0,
      hidden:hidden(), visible, moving:steps.length>0, manual:zoom!==1 || dx!==0 || dy!==0,
      cartDisabled:!!zone || finished() || cart!==end || ['noise','fix'].includes(staff.state)
    };
  }
  function beacon(pt, height, color) {
    const [x, y] = proj(pt);
    const grad = g.createRadialGradient(x, y - height, 0, x, y - height, 0.68);
    grad.addColorStop(0, color + '9c');
    grad.addColorStop(1, color + '00');
    g.fillStyle = grad;
    g.fillRect(x - 0.7, y - height - 0.7, 1.4, 1.4);
    dot(x, y - height, 0.086, color);
  }
  function inspectionPane() {
    const [x,y] = channel.window;
    const corner = (dx,dy) => proj([x+dx,y+dy]);
    const glass = [corner(-.44,-.44),corner(.44,-.44),corner(.44,.44),corner(-.44,.44)];
    g.beginPath();
    for (const [u,v] of glass) g.lineTo(u,v);
    g.closePath();
    g.fillStyle = '#62cfe327';
    g.fill();
    stroke([corner(-.38,.05),corner(.03,-.36)],'#c4faff9c',.033);
    stroke([corner(-.37,.22),corner(.14,-.29)],'#c4faff64',.016);
  }
  function conveyor(frame) {
    const { carrier, retracted, transfer, target, carton, dispatch } = frame;
    deck.part(g,'dispatch',dispatch);
    deck.part(g, 'transfer', transfer);
    // Once retracted, the far leaf sits behind the rising platform and its load.
    const farLeaf = () => deck.part(g,'leaf_1',frame.farLeaf);
    if (retracted) farLeaf();
    if (frame.showCarrier) deck.part(g, 'carrier', carrier);
    const [ex,ey] = vaultEntry;
    const portal = ex+channel.shutterOffset;
    const shutters = () => {
      const offset = .26+frame.portOpen*channel.leafTravel;
      deck.part(g,'port_1',[portal,ey-offset,channel.level]);
      deck.part(g,'port1',[portal,ey+offset,channel.level]);
    };
    const behindDoor = target && target[1]===ey && target[0]<portal;
    if (!behindDoor) shutters();
    if (target) deck.part(g, 'K_17', target);
    if (carton) deck.part(g, 'districtcargo', carton);
    if (behindDoor) shutters();
    if (!retracted) farLeaf();
    deck.part(g,'leaf1',frame.nearLeaf);
    inspectionPane();
  }
  function shift() {
    if (cart !== end || ['noise', 'fix'].includes(staff.state)) return;
    if ([pos, ...steps].some(([x, y]) => x === 7 && y >= 3 && y <= 5)) {
      note('Путь Рэна пересекает рельсы. Остановись вне рельсов.');
      return;
    }
    const guard = patrols[0].pos;
    if (Math.abs(guard.x-7) < 1 && guard.y >= 3 && guard.y <= 5) {
      note('Патрульный на рельсах щита.');
      return;
    }
    end = end === 3 ? 5 : 3;
    hear(0,[6,end],driveNoise,'Патрульный услышал движение щита');
  }
  function light() {
    dark = !dark;
    for (const guard of patrols) guard.lit = !dark;
    note(dark ? 'В полумраке патруль видит ближе.' : 'Освещение восстановлено.');
  }
  function update(dt) {
    if (dt <= 0 || !run || selecting() || finished()) return;
    advance(dt);
    time += dt;
    cart += Math.sign(end - cart) * Math.min(Math.abs(end - cart), dt * 1.35);
    if (!steps.length && task === 'scan') resolveTask();
    if (steps.length) {
      const b = steps[0];
      const from = { x:pos[0], y:pos[1] }, to = { x:b[0], y:b[1] };
      const shaft = from.x !== to.x && from.y !== to.y;
      const speed = shaft ? 4.6 : hidden() || same(b, hole) ? 1.2 : low ? 1.65 : 3.25;
      const step = walkStep(from, to, dt, speed);
      if (step.distance) heading = step.heading;
      pos = step.arrived ? steps.shift() : [step.pos.x, step.pos.y];
      if (step.arrived && !shaft && !hidden()) {
        const room = [A,B].findIndex(floor=>floor.has(pos.join()));
        if (room >= 0) hear(room,pos,stepNoise(low),'Охрана услышала шаги');
      }
      if (!steps.length) {
        if (hidden()) note('Рэн спрятался. Нажми на пол со стороны нужного выхода.');
        resolveTask();
      }
    }
    if (!finished()) security(dt);
    camera.update(pos, steps, dt);
    zone = camera.active;
  }
  function marker(pt, col, r = 0.25) {
    const [x, y] = loc.project(pt);
    dot(x, y, r, col);
  }
  function draw() {
    const W = c.width,
      H = c.height,
      t = ease(camera.weight(1)),
      front = camera.opacity('vaultFront'),
      reveal = 1 - front;
    loc = frame(W, H);
    const { s, project } = loc;
    const guards = patrols.map(p=>[p.pos.x,p.pos.y,Math.PI/2-p.heading,p.moving ? 0 : p.wait || 1]);
    const shaft = inShaft();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    g.setTransform(s, 0, 0, s, loc.x, loc.y);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    deck.shaft(g);
    deck.vault(g, dark);
    const freight = freightFrame(job, branch, elapsed, regular);
    deck.part(g, 'riser', freight.riser);
    deck.sorting(g, dark);
    deck.overlays.forEach((drawCells, i) => {
      g.globalAlpha = i ? reveal : 1 - t;
      if (g.globalAlpha > 0) drawCells(g,visibleCells(i));
    });
    g.globalAlpha = 1;
    if (steps.length) {
      const shown = [];
      for (const p of steps) {
        if ((zone ? A : B).has(p.join())) break;
        shown.push(p);
      }
      const route = [pos, ...shown].map(project);
      stroke(route, '#001421aa', 0.135);
      stroke(route, '#8effea', 0.073, [0.17, 0.145]);
      if (shown.length) marker(shown.at(-1), '#70ffdf', 0.16);
    }
    conveyor(freight);
    if (!topView) {
      g.globalAlpha = front;
      // Leave the physical cargo opening clear through both foreground passes.
      g.save();
      const [ex,ey] = vaultEntry;
      const [u,v] = proj([ex,ey+.54]);
      const [r,b] = proj([ex,ey-.54]);
      g.beginPath();
      g.rect(-10,-12,22,22);
      const sill = -channel.level*.866;
      g.moveTo(u,v+sill);
      g.lineTo(r,b+sill);
      g.lineTo(r,b+sill-.84);
      g.lineTo(u,v+sill-.84);
      g.closePath();
      g.clip('evenodd');
      g.drawImage(icons.gate, -10, -12, 22, 22);
      g.drawImage(icons.wing, -10, -12, 22, 22);
      g.restore();
      if (reveal < 1) {
        const roof = [
          [-2.93, -4.13],
          [0.1, -5.64],
          [2.28, -4.57],
          [-0.75, -3.04],
          [-2.93, -4.13]
        ];
        stroke(roof, '#19364b', 0.06);
        g.fillStyle = '#132838';
        g.fill();
        for (let j = 1; j < 5; j++)
          stroke(
            [
              [-2.93 + j * 0.6, -4.13 - j * 0.3],
              [-0.75 + j * 0.6, -3.04 - j * 0.3]
            ],
            '#254356',
            0.038
          );
      }
      g.globalAlpha = 1;
    }
    const actorOpacity = p => hidden() || shaft ? 1 : runner.actorOpacity(pos,p,low);
    function guard(pt, i) {
      if (topView) return marker(pt, '#ff7857', 0.32);
      g.save();
      g.globalAlpha = (i ? reveal : 1) * actorOpacity(pt);
      const npc = patrols[i];
      runner.guard(g, i, pt, time, s, dark, npc);
      if (npc.pursuit || npc.visible || npc.sound) {
        const [x,y] = proj(pt);
        const color = npc.pursuit ? '#ff755a' : '#ffd36b';
        const scale = Math.max(1,66/s);
        g.translate(x,y-2.23);
        g.scale(scale,scale);
        dot(0,0,.2,'#061822',color);
        g.fillStyle = color;
        g.textAlign = 'center';
        g.font = 'bold .32px monospace';
        g.fillText(npc.pursuit && !npc.pursuit.lost ? '!' : '?',0,.11);
        if (npc.visible && !npc.pursuit) {
          g.fillStyle = '#061822';
          g.fillRect(-.44,.25,.88,.08);
          g.fillStyle = color;
          g.fillRect(-.44,.25,.88*npc.suspicion,.08);
        }
      }
      g.restore();
    }
    if (!topView)
      for (const [i, pt] of m.vent.entries()) {
        if (i && !reveal) continue;
        const [x, y] = proj(pt);
        g.save();
        g.translate(x, y - 0.1);
        g.globalAlpha = i ? reveal : 1 - t;
        stroke(
          [
            [-0.59, 0],
            [0, -0.3],
            [0.59, 0],
            [0, 0.3],
            [-0.59, 0]
          ],
          '#8affea',
          0.058
        );
        g.fillStyle = '#063342';
        g.fill();
        for (let n of [-0.16, 0, 0.16])
          stroke(
            [
              [-0.18 + n, 0.09 + n / 2],
              [0.18 + n, -0.09 + n / 2]
            ],
            '#79e4e6',
            0.054
          );
        g.restore();
      }
    const queue = runner.queue();
    // The moving scanner and pickup guard share the actors' world depth order.
    for (const [part,at] of [[freight.head,freight.optics],['cover',freight.cover]]) {
      queue.add({x:at[0],y:at[1]}, () => deck.part(g,part,at));
    }
    queue.add({x:7,y:cart}, () => {
      g.save();
      g.globalAlpha = runner.shieldOpacity(pos,cart,low);
      deck.part(g, 'shield', [7, cart, 0]);
      g.restore();
    });
    queue.add({x:staff.p[0],y:staff.p[1]}, () => worker(t, actorOpacity(staff.p)));
    guards.forEach((pt,i) => queue.add({x:pt[0],y:pt[1]}, () => guard(pt,i)));
    queue.add({x:pos[0],y:pos[1]}, () => {
      runner.draw(g, {pos, next:steps[0], heading, time, low, dark,
        interception:intercepting() ? {elapsed,pickupStart} : undefined,
        carrying:job==='carry', visible, scale:s, hole, layout:m});
      if (hidden() || shaft) marker(pos, '#74f9ee', .2);
    });
    queue.paint();
    if (job === 'carry' && !zone) beacon(m.lift, 0.05, '#84ffe1');
    paintAim();
  }
  function selfAt(p) {
    const [x,y] = loc.project(pos);
    const [u,v] = pixels(p);
    const at = {x:(u-loc.x)/loc.s, y:(v-loc.y)/loc.s};
    return (runner?.hit(at) || Math.hypot(at.x-x,at.y-y+.69)<.49) ? ren.pressSelf() : undefined;
  }
  function openMenu(options) {
    if (!menu) return;
    const r = c.getBoundingClientRect();
    const k = r.width/c.width;
    const anchor = runner.anchor(options.quiet);
    const {left,top,width,height} = viewport;
    menu.open({
      x:r.left+(loc.x+loc.s*anchor.x)*k,
      y:r.top+(loc.y+loc.s*anchor.y)*k,
      scale:anchor.scale*loc.s*k,
    }, {...options,frame:{x:r.left+left*k,y:r.top+top*k,width:width*k,height:height*k}});
  }
  function tap(e) {
    if (!loc) return;
    const rect = c.getBoundingClientRect(),
      u = (((e.clientX - rect.left) * c.width) / rect.width - loc.x) / loc.s,
      v = (((e.clientY - rect.top) * c.height) / rect.height - loc.y) / loc.s;
    const near = (pt, h, r) => {
      let [x, y] = loc.project(pt);
      return Math.hypot(u - x, v - y + (topView ? 0 : h)) < r;
    };
    if (finished()) return;

    if (intercepting()) return;
    if (!zone && job === 'hold' && near(reader, 1.38, .68)) {
      if (scannerReady()) return ren.interact('scan');
      return note('Сначала отвлеки оператора у щита.');
    }
    if (zone && job === 'vault' && near(m.key, 0.87, 0.75)) return ren.interact('take');
    if (!zone && job === 'carry' && near(m.lift, 0.05, 0.67)) return ren.interact('exit');
    // The top edge of the shield projects over the district crossing.
    const grate = channel.grates.find(p => near(p,0,.13));
    if (grate && (zone ? B : A).has(grate.join())) return ren.move(point(grate));
    if (!zone && near([7, cart], 0.86, 0.59))
      return !noise && ['intro', 'incoming', 'hold'].includes(job) ? sound() : shift();
    if (!zone && near(m.switch, 1.04, 0.55)) return light();
    let q = (topView ? [u, v] : [(u + 2 * v) * Math.SQRT1_2, (2 * v - u) * Math.SQRT1_2]).map(Math.round);
    if (!zone && (near(hole, 0.38, 0.66) || same(q, hole))) return moveTo([hole], true);
    for (let i of [0, 1])
      if ((topView || wide || zone === i) && near(m.vent[i], 0.1, 0.65))
        return moveTo([m.vent[i], m.vent[1 - i]]);
    if (near(rail.cell, rail.height, rail.radius) || (!zone && near([-3, -0.5], 0.88, 0.75)))
      return moveTo([zone ? [-2, 2] : [-3, -1]]);
    if (near([1, -1.5], 0.5, 0.65) || near([1, -4], 0.08, 0.64) || (!zone && near([1, -4.5], 0.9, 0.78)))
      return moveTo([zone ? [1, 0] : [1, -5]]);

    if (!floor.has(q.join())) {
      note('Выбери клетку пола. Двойной тап вне пола вернёт исходный кадр.');
      return;
    }
    if ((zone ? A : B).has(q.join())) return;
    ren.move(point(q));
  }

  let selfCommand,
    aim = null,
    trail = [],
    lastBlank = -Infinity;
  function home() {
    camera.home();
  }
  const fit = (W,H) => Math.min(W/11.9,H/11.7);
  function frame(W,H) {
    const {left,top,width,height} = viewport ?? {left:0,top:0,width:W,height:H};
    const {x,y,scale:s} = camera.frame(width,height,fit(width,height));
    return {s, x:left+width/2-x*s, y:top+height/2-y*s, project:proj};
  }
  const clientPoint = (e) => ({x:e.clientX, y:e.clientY});
  function pixels(p) {
    const r = c.getBoundingClientRect();
    return [((p.x-r.left)*c.width)/r.width, ((p.y-r.top)*c.height)/r.height];
  }
  function pan(from, to, scale) {
    if (!camera.settled) return;
    const W=c.width, H=c.height;
    const {left,top,width,height} = viewport ?? {left:0,top:0,width:W,height:H};
    const local = ([x,y]) => ({x:x-left,y:y-top});
    camera.adjust(width,height,fit(width,height),scale,local(from),local(to));
    loc = frame(W,H);
  }
  function cell(p) {
    const x = (p[0] - loc.x) / loc.s,
      y = (p[1] - loc.y) / loc.s;
    return [Math.round((x + 2 * y) * Math.SQRT1_2), Math.round((2 * y - x) * Math.SQRT1_2)];
  }
  function hold(p) {
    const q = cell(p);
    const previous = aim ? trail : undefined;
    aim = null;
    trail = [];
    if (!(zone ? B : A).has(q.join()) && !G.has(q.join())) return;
    const route = plan([q]);
    if (!route) return;
    aim = q;
    trail = approachWalk(previous,point(q),route.map(point),
      (via,target) => plan([pair(via)],false,pair(target))?.map(point),
      (via,target) => {
        try { return path(pair(via),pair(target),false).length === 2; }
        catch { return false; }
      },prefix().length);
  }
  // Suppress the browser's selection handles only where the game owns touch.
  function preventNative(e) {
    if (e.cancelable) e.preventDefault();
  }
  for (const type of ['touchstart', 'selectstart', 'dragstart', 'contextmenu']) {
    c.addEventListener(type, preventNative, { passive: false });
  }
  c.onwheel = (e) => {
    e.preventDefault();
    if (!loc || input.drag) return;
    const p = pixels(clientPoint(e));
    pan(p, p, wheelFactor(e));
  };
  c.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
  const held = createWalkHold(p => input.aim(p));
  const selecting = () => input.drag?.kind === 'aim' && !selfCommand && !inTransit() && !finished();
  function clearAim() {
    held.clear();
    aim = null;
    trail = [];
    selfCommand = undefined;
  }
  function cancelInput() {
    input.clear();
    clearAim();
    lastBlank = -Infinity;
    menu?.close();
  }
  const input=roomGesture({
    cancel() { clearAim(); lastBlank=-Infinity; },
    steer(p) {
      if (selfCommand || inTransit()) return;
      held.steer(p);
      lastBlank=-Infinity;
      hold(pixels(p));
    },
    pan(from,to,ratio) { pan(pixels(from),pixels(to),ratio); }
  });
  c.onpointerdown = (e) => {
    if (!loc || e.button === 1) return;
    preventNative(e);
    c.setPointerCapture(e.pointerId);
    const p = clientPoint(e);
    if (input.down(e,p)) return;
    selfCommand = selfAt(p);
    if (!selfCommand && !inTransit() && !finished())
      held.start(p, () => input.drag?.kind === 'pending' && !inTransit() && !finished(), e);
  };
  c.onpointermove = (e) => input.move(e,clientPoint(e));
  c.onpointercancel = c.onlostpointercapture = (e) => {
    if(input.release(e.pointerId)) clearAim();
  };
  c.onpointerup = (e) => {
    if (!input.has(e.pointerId)) return;
    input.move(e,clientPoint(e));
    const drag=input.release(e.pointerId);
    if (!drag) return;
    if (selfCommand && !drag.slid && drag.kind !== 'pan') {
      ren.self(selfCommand,openMenu);
    } else if (drag.kind === 'aim') {
      if (aim) ren.move(point(aim),trail);
    } else if (drag.kind === 'pending') {
      const blank = !floor.has(cell(pixels(drag.start)).join());
      const now=e.timeStamp ?? performance.now();
      if (blank && now - lastBlank < 380) {
        home();
        lastBlank = -Infinity;
      } else {
        lastBlank = blank ? now : -Infinity;
        tap({clientX:drag.start.x,clientY:drag.start.y});
      }
    }
    clearAim();
  };
  function paintAim() {
    const drag=input.drag;
    if (!selecting()) return;
    const p = pixels(drag.target);
    const q = aim || cell(p);
    const col = aim ? '#ffed94' : '#ff9679';
    if (aim) stroke([pos,...trail.map(pair)].map(proj), col, 0.076, [0.17, 0.125]);
    const [x, y] = q;
    if ((zone ? B : A).has(q.join()) || G.has(q.join())) {
      const ring = [
        [x - 0.5, y - 0.5],
        [x + 0.5, y - 0.5],
        [x + 0.5, y + 0.5],
        [x - 0.5, y + 0.5],
        [x - 0.5, y - 0.5]
      ].map(proj);
      stroke(ring, '#092131', 0.13);
      stroke(ring, col, 0.065);
      g.fillStyle = col + '40';
      g.fill();
    }
  }

  reset();
  return {
    update,
    reset,
    startLoad,
    sound,
    moveTo,
    order,
    shift,
    light,
    home,
    hud,
    stop: ren.stop,
    cancelInput,
    setViewport(rect) {
      viewport = rect;
      loc = frame(c.width,c.height);
    },
    toggleZoom() {
      if (hud().manual) return home();
      const p = [viewport.left+viewport.width/2,viewport.top+viewport.height/2];
      pan(p,p,1.55);
    },
    toggleSound() { muted = !muted; },
    toggleRun() {
      cancelInput();
      run = !run;
    },
    toggleLow: ren.toggle,
    render() {
      draw();
    },
    prepareFrame() {
      loc = frame(c.width, c.height);
    },
    visibleCells,
    snapshot() {
      const view = camera.manual, cam = camera.weight(1), cover = camera.opacity('vaultFront');
      return { job, guards:patrols.map(p=>({pos:p.pos,heading:p.heading,sound:p.sound,
        suspicion:p.suspicion,visible:p.visible,last:p.pursuit?.last,grip:p.pursuit?.grip})), staff: staff.state, zone, cam, cover, regular, number, pos, steps, drag:input.drag ?? null, view, loc };
    }
  };
}
