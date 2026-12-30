import { interactionRing, walkColor } from '../../shared/ren/walk';
import { channel, freightFrame, storagePhase, deliveryTime, vaultEntry, reader, scanEnd, pickupStart } from './freight.js';
import { chair, observation, rooms, turnstile, controls, desk } from '../shift/sorting/layout.json';
import { sightCells } from '../../shared/ren/sight-cells';
import { PostGuard, PostObserver, PatrolRoute, stepNoise } from '../../entities/shift';
const directions = [{x:-1,y:0}, {x:0,y:-1}, {x:1,y:0}, {x:0,y:1}];
import { arcText, paintAvailable, paintSelection, selectionTargets } from './selection.js';
import { railTarget, sortingCamera } from './areas.js';
import { createRenControls } from '../../shared/ren/controls';
import { approachWalk, createWalkHold, walkHoldLabel } from '../../shared/ren/walk-hold';
import { roomGesture, wheelFactor } from '../../shared/ren/room-gesture.ts';
// One simulation per page or test, no campaign persistence.
export function createMission(document, m, { gridRoute, cellKey, walkStep, WalkMemory, walkPrefix, joinWalk }, runner, deck, menu) {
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

  const circuits = [rooms.sorting,rooms.vault].map(({patrol})=>[...patrol,patrol[0]]);
  const vault = rooms.vault;
  const {post:postArea,breaker,power} = rooms.sorting.fixtures;
  const cells = (rect,height) => [...grid([rect])].map(k=>[...k.split(',').map(Number),height]);
  const station = cells(postArea,1);
  const fittings = [...m.boxes,...cells(power,1),...cells(breaker,1)];
  const insidePost = ([x,y]) => x>=postArea[0]-.5 && x<=postArea[1]+.5 && y>=postArea[2]-.5 && y<=postArea[3]+.5;
  const fixtures = [
    [...fittings,...station],
    [...vault.stock.map(({x,y,count})=>[x,y,count]),
      ...cells(vault.fixtures.receiver,1),
      // Adjacent faces of this solid machine share an edge, with no sight slit.
      ...cells(vault.fixtures.inspection,2).map(cell=>[...cell,.5])]
  ];
  let dark = false, patrols, posts, observer, reporting;
  const live = () => staff.state === 'sit';
  const [left,right,nearRow,farRow] = observation.approach;
  function onMonitor(p) {
    return live() && p.x>=left-.5 && p.x<right+.5 &&
      p.y>=Math.max(nearRow-.5,observation.apronEdge) && p.y<farRow+.5;
  }
  function operatorSees(p) {
    if (onMonitor(p)) return true;
    if (live()) {
      if (Math.hypot(p.x-chair[0],p.y-chair[1])>observation.deskRange ||
          !observer.seesPoint(posts[0],p,false)) return false;
      // A low target can still be seen alongside the first screen at the turnstile.
      if (!low) return true;
      const [edgeX,edgeY]=observation.screenEdge;
      return (p.y-chair[1])*(edgeX-chair[0]) < (edgeY-chair[1])*(p.x-chair[0]);
    }
    if (insidePost(staff.p)) return false;
    return observer.seesPoint(posts[0],p,low);
  }
  function syncObserver() {
    observer.pos = point(staff.p);
    observer.heading = staff.face*Math.PI/2;
  }
  function resetPatrols() {
    observer = new PostObserver(point(chair),Math.PI/2);
    reporting = false;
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
      const open = p => floor.has(cellKey(p)) && !blocked.has(cellKey(p));
      return {
        tiles: Array.from(floor, key => point(key.split(',').map(Number))),
        open,
        next: (from,to) => gridRoute(from,directions,p=>cellKey(p)===cellKey(to),(_,p)=>open(p))?.[0],
        clear(from,to,quiet) {
          const dx=to.x-from.x, dy=to.y-from.y, distance=Math.hypot(dx,dy);
          return rayLength(i,pair(from),Math.atan2(dy,dx),fixtures[i],quiet,distance) >= distance;
        }
      };
    });
  }

  function rayLength(i, h, a, items, low, range) {
    const dx = Math.cos(a) || 1e-8,
      dy = Math.sin(a) || 1e-8;
    let far = range;
    for (const [x, y, height, half = .48] of items) {
      if (height < 2 && !low) continue;
      const l = (x - half - h[0]) / dx,
        r = (x + half - h[0]) / dx,
        u = (y - half - h[1]) / dy,
        d = (y + half - h[1]) / dy;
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
    if (!i && !insidePost(staff.p)) {
      syncObserver();
      if (observer.hearAtPost(posts[i],point(source),radius,time)) note('Оператор услышал шаги');
    }
    if (patrols[i].listen(posts[i],point(source),radius,time)) note(reason);
  }
  function security(dt, theft) {
    syncObserver();
    const player = {pos:point(pos),quiet:low,exposed:!hidden() && !inShaft() && inside(...pos,0)};
    const confirmed = observer.recognize(posts[0],dt,player,operatorSees(player.pos),insidePost(staff.p),theft);
    if (confirmed) {
      patrols[0].report(player.pos);
      seenOnce = true;
      if (!reporting) note('Оператор вызвал охрану');
    }
    reporting = confirmed;
    visible = observer.visible || reporting;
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
    if (reporting && !guard.pursuit?.grip) return 'Вызов охраны';
    if (observer.visible && !guard.pursuit) return 'На виду';
    if (guard.pursuit) return guard.pursuit.grip ? 'Захват' : guard.pursuit.lost ? 'Ищет Рэна' : 'Погоня';
    if (guard.visible) return 'На виду';
    if (guard.sound) return 'Проверяет шум';
    return '';
  }
  function visibleCells(i) {
    const post = posts[i];
    return sightCells(post.tiles, i ? [patrols[i]] : [patrols[i],observer], post.open,
      (guard,p) => guard === observer ? operatorSees(p) : guard.seesPoint(post,p,low),
      guard => guard === observer ? reporting : !!(guard.pursuit && !guard.pursuit.lost));
  }
  const A = grid(m.room),
    B = grid(m.store),
    G = grid(m.bridge),
    floor = new Set([...A, ...G, ...B]),
    hole = [4, 4],
    same = (a, b) => String(a) == String(b);
  const rail = railTarget(m);
  const actions = selectionTargets(m,controls,vault,hole,rail);
  const camera = sortingCamera(m, proj, A, B, G);
  // Traversals use their existing walk routes and interruption rules. They
  // have no delayed task to execute, so only decorate the current route.
  let traversal, badge, choice;
  function selection() {
    if (finished()) return;
    const key = task || (steps.length && traversal);
    if (!key) return;
    return anchor(key);
  }
  function anchor(key) {
    const target = actions[key];
    if (camera.weight(1)>.5) {
      if (key==='vent') return {...target,cell:m.vent[1]};
      if (key==='bridge') return {...target,...target.reverse};
    }
    return target;
  }
  let pos,
    steps,
    low,
    time,
    run,
    topView = false,
    wide = false,
    heading,
    visible,
    loc,
    zone;
  let message = '', messageUntil, panel, muted = false, viewport;
  const note = text => { message = text; messageUntil = time + 3.5; };
  const hidden = () => same(pos, hole);
  function reset() {
    camera.reset(0);
    initJob();
    traversal = badge = undefined;
    pos = m.lift;
    steps = [];
    low = false;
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
  // The turnstile is the only staff crossing of the rail.
  function staffPath(start,dest) {
    const door = [postArea[1],turnstile[1]];
    const landing = [door[0]+1,door[1]];
    const interior = grid([postArea]);
    const local = (a,b) => walk(interior,a,b,[...grid([desk])]);
    if (insidePost(start) && insidePost(dest)) return local(start,dest);
    if (insidePost(start)) return [...local(start,door),...path(landing,dest)];
    if (insidePost(dest)) return [...path(start,landing),...local(door,dest)];
    return path(start,dest);
  }
  function path(a, b, allow, avoid) {
    const blocked = fixtures.flat().map(v=>v.slice(0,2).join());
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
    return walkPrefix(point(pos), steps.map(point), !run && memory.owns(steps)).map(pair);
  }
  function plan(points, allow=false, avoid, keep=prefix()) {
    if (inTransit()) return;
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
  function follow(route, ordinary, passage) {
    dismissChoice();
    traversal = passage;
    steps = route;
    if (ordinary) memory.start(route);
    else memory.clear();
    task = '';
    painted = '';
    note('');
  }
  function moveTo(points, allow=false, passage) {
    if (passage && traversal===passage && steps.length) return true;
    const route = plan(points,allow);
    if (!route) {
      note('Проход занят. Выбери свободную клетку рядом.');
      return false;
    }
    follow(route,points.length===1 && !allow,passage);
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
    get moving() { return steps.length > 0 || waitingForCase(); },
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
  let job, elapsed, task, branch, seenOnce, painted, requested;
  const storage = () => job==='vault' ? storagePhase(elapsed,requested) : undefined;
  const available = () => storage()==='early' || storage()==='ready';
  // The return trip accepts an order, but only the open receiver releases K-17.
  const canOrderPickup = () => available() || storage()==='returning';
  const waitingForCase = () => task==='take' && !steps.length && storage()==='returning';
  const intercepting = () => job === 'transfer' && branch === 'scanner';
  const scannerReady = () => job === 'hold' && (staff.state === 'generator' || staff.state === 'fix');
  const consoleCell = controls.scan;
  const finished = () => job === 'done' || job === 'caught';
  function stage(next) {
    job = next;
    elapsed = 0;
    // A parcel changing stage must not cancel an independent walk to the breaker.
    if (task !== 'cut' || next === 'first' || finished()) task = '';
    painted = '';
    note('');
  }
  let staff, regular, number, signal, switchedAt;
  const restoreTime = 7.5;
  const parcelInterval = 12.5;
  const canCut = () => signal === 'ready' && !zone && !finished() && !intercepting();
  function resetStaff() {
    staff = { p: chair, way: [], state: 'sit', clock: 0, walk: 0, face: 1 };
    regular = 0;
    number = 0;
    signal = 'ready';
    switchedAt = -Infinity;
  }
  function staffState(state) {
    if (live() !== (state === 'sit')) {
      observer.resetSuspicion();
      observer.loseSight();
      reporting = false;
    }
    staff.state = state;
    staff.clock = 0;
    painted = '';
  }
  function setBlackout(off) {
    dark = off;
    observer.lit = !dark;
    for (const guard of patrols) guard.lit = !dark;
    signal = off ? 'pending' : 'spent';
    note(off ? 'Аварийный свет. Оператор идёт к генератору.' : 'Свет восстановлен. Автомат заблокирован.');
    chooseWork();
  }
  function chooseWork() {
    const w = staff;
    // Once Ren has started the release the operator can approach, but cannot
    // redirect the moving case. Re-evaluate the destination at actual pickup.
    const next = signal === 'pending' ? 'generator'
      : job === 'hold' || intercepting() ? 'check' : 'back';
    if (w.state === 'sitdown' || (w.state === 'rise' && w.clock <= .48)) return;
    if (w.state === 'sit') {
      if (next !== 'back') staffState('rise');
      return;
    }
    if (w.state === next || (next === 'generator' && w.state === 'fix')) return;
    const dest = next === 'back' ? chair : next === 'generator' ? controls.restore : consoleCell;
    const start = w.p.map(Math.round);
    w.way = staffPath(start,dest);
    if (same(w.p,start)) w.way.shift();
    staffState(next);
  }
  function arrive() {
    if (staff.state === 'back') {
      staff.face = 1;
      staffState('sitdown');
    } else if (staff.state === 'generator') {
      staff.face = 3;
      staffState('fix');
    } else if (staff.state === 'check' && job === 'hold') {
      staff.face = 2;
      staffState('inspect');
    }
  }
  function staffTick(dt) {
    const w = staff;
    w.clock += dt;
    if (w.state === 'rise' && w.clock > .48) chooseWork();
    // Look towards the last audible step, without taking a pursuit assignment.
    w.listening = !!observer.sound && !insidePost(w.p) && time-observer.heardAt < .72;
    if (w.listening) {
      w.face = Math.atan2(observer.sound.x-w.p[0],observer.sound.y-w.p[1])*2/Math.PI;
      w.clock -= dt;
      return;
    }
    if (observer.sound) {
      observer.sound = undefined;
      if (w.state === 'fix') w.face = 3;
      if (w.state === 'inspect') w.face = 2;
    }
    if (w.way.length) {
      const [x, y] = w.p,
        [u, v] = w.way[0],
        d = Math.hypot(u - x, v - y),
        k = Math.min(1, (dt * 1.94) / (d || 1));
      w.face = u > x ? 1 : u < x ? 3 : v > y ? 0 : 2;
      // Sidestep past the chair facing the workbench, then turn into the aisle.
      if (x === chair[0] && u === x) w.face = w.face === 2 ? 1.5 : .5;
      // Turn toward the line while passing the reader on the last outward step.
      if (y === turnstile[1] && v === y && u === postArea[1]+1 && w.way[1]?.[1] < y)
        w.face = 1.5;
      w.walk += k * d;
      w.p = k === 1 ? w.way.shift() : [mix(x, u, k), mix(y, v, k)];
    }
    if (!w.way.length) arrive();
    if (w.state === 'fix' && w.clock >= restoreTime) {
      if (task === 'scan') {
        // Finish only an unavoidable crossing, never retarget the player to the vault.
        steps = inTransit() ? steps.slice(0,1) : [];
        task = '';
      }
      setBlackout(false);
    } else if (w.state === 'inspect' && w.clock >= 1.15) {
      branch = 'vault';
      stage('transfer');
      chooseWork();
    } else if (w.state === 'sitdown' && w.clock > .48) {
      staffState('sit');
      chooseWork();
    }
  }
  function worker(opacity) {
    const w = staff;
    g.save();
    g.globalAlpha = opacity;
    runner.operator(g, w, time, loc.s, dark);
    g.restore();
  }

  function initJob() {
    resetStaff();
    branch = '';
    requested = false;
    seenOnce = false;
    stage('first');
  }
  function enabled(what) {
    switch (what) {
      case 'cut': return canCut();
      case 'scan': return scannerReady();
      case 'take': return canOrderPickup();
      case 'request': return storage()==='stored';
      case 'exit': return job==='carry';
      default: return true;
    }
  }
  function order(what) {
    dismissChoice();
    if (task===what || !enabled(what)) return;
    if (zone !== Number(what === 'take' || what === 'request')) {
      note('Сначала вернись в нужное помещение.');
      return;
    }
    if (!camera.settled) return;
    const route = approach(what);
    if (!route) return note('Подойди с другой стороны.');
    follow(route,false);
    task = what;
    if (what!=='take' || storage()!=='returning') note('Тап по Рэну остановит движение.');
    if (run) resolveTask();
  }
  function approach(what) {
    const obj = what === 'cut' ? controls.cut : what === 'exit' ? m.lift : what === 'scan' ? consoleCell :
      what === 'request' ? vault.terminal.approach : m.key;
    if (what==='vent') return plan([m.vent[zone]]);
    if (what==='rail') return plan([m.rail[zone]]);
    if (what==='bridge') return plan([zone ? [1,-5] : m.door[0]]);
    const [x,y] = what==='hole' ? hole : obj;
    const targets =
      what !== 'take' && what !== 'hole'
        ? [obj]
        : [
            [x, y + 1],
            [x - 1, y],
            [x + 1, y],
            [x, y - 1]
          ];
    // A pickup tap can finish a walk around the island without cutting back
    // across the opposite aisle. Keep the actual gesture path, including bends.
    const [left,right,back,front] = vault.fixtures.inspection;
    const [u,v] = steps.at(-1) ?? pos;
    const flank = u>=left-1 && u<=right+1 && (v===back-1 || v===front+1);
    const via = what==='take' && memory.owns(steps) && (flank || targets.some(p=>same(p,[u,v])));
    const keep = via ? steps : prefix();
    // Prefer the west pickup on equal lengths when approaching from the island.
    if (what==='take' && (keep.at(-1) ?? pos)[0]<x)
      [targets[0],targets[1]] = [targets[1],targets[0]];
    const options = [];
    for (let q of targets) {
      if (!(zone ? B : A).has(q.join())) continue;
      const route = plan([q],false,undefined,keep);
      if (route) options.push(route);
    }
    options.sort((a, b) => a.length - b.length);
    return options[0];
  }

  function dismissChoice() { choice = undefined; }
  function choose(key) {
    lastBlank = -Infinity;
    if (inTransit() || task===key || (steps.length && traversal===key)) return;
    if (!enabled(key)) return;
    choice = {key,zone};
    menu?.close();
  }
  function currentChoice() {
    if (!choice) return;
    const {key} = choice;
    if (finished() || inTransit() || zone!==choice.zone || !enabled(key)) {
      dismissChoice();
      return;
    }
    const route = approach(key);
    const [title,action,description] = arcText[key];
    const hint = key==='take' && storage()==='returning' ? 'Забрать после подъёма' : description;
    return {key,title,action,hint,route,walk:key!=='exit' && !!route?.length,
      target:anchor(key)};
  }
  function confirmChoice(command) {
    const pick = currentChoice();
    dismissChoice();
    if (!pick) return;
    const {key,route,walk} = pick;
    if (command==='walk') {
      if (walk) ren.move(point(route.at(-1)),route.map(point));
      return;
    }
    if (command!=='use') return;
    switch (key) {
      case 'hole': return moveTo([hole],true,key);
      case 'vent': return moveTo([m.vent[zone],m.vent[1-zone]],false,key);
      case 'rail': return moveTo([zone ? [-2,2] : [-3,-1]],false,key);
      case 'bridge': return moveTo([zone ? [1,0] : [1,-5]],false,key);
      default: return ren.interact(key);
    }
  }
  function resolveTask() {
    if (steps.length) return;
    if (task === 'cut' && same(pos,controls.cut) && canCut()) {
      task = '';
      heading = Math.PI;
      switchedAt = time;
      setBlackout(true);
    } else if (task === 'scan' && scannerReady() && same(pos,consoleCell)) {
      heading = Math.atan2(controls.panel[0]-pos[0],controls.panel[1]-pos[1]);
      branch = 'scanner';
      stage('transfer');
    } else if (task==='request' && storage()==='stored' && same(pos,vault.terminal.approach)) {
      task = '';
      heading = Math.atan2(vault.terminal.panel[0]-pos[0],vault.terminal.panel[1]-pos[1]);
      requested = true;
      elapsed = 0;
      note('К‑17 едет на приёмник.');
    } else if (task==='take' && available() &&
        Math.abs(pos[0]-m.key[0])+Math.abs(pos[1]-m.key[1])===1) {
      stage('carry');
    } else if (job === 'carry' && same(pos, m.lift)) {
      stage('done');
      run = false;
    }
  }
  function advance(dt) {
    elapsed += dt;
    // The clamp wins a tie. A tap does not reserve the case in transit.
    if (task==='take' && !canOrderPickup()) {
      task = '';
      steps = [];
      note('Захват закрылся. Кейс уходит в стеллаж.');
    }
    if (job === 'incoming' && elapsed >= 4.5) {
      stage('hold');
      chooseWork();
    }
    staffTick(dt);
    if (intercepting() && elapsed >= scanEnd) heading = Math.PI;
    if (job === 'transfer' && elapsed >= deliveryTime[branch]) {
      if (intercepting()) {
        stage('carry');
        chooseWork();
      } else stage('vault');
      regular = 0;
    }
    if (regular >= 0) {
      regular += dt;
      if (regular >= parcelInterval - 1e-9) {
        number++;
        const remainder = Math.max(0,regular-parcelInterval);
        if (job === 'first') {
          stage('incoming');
          elapsed = remainder;
          regular = -1;
        } else regular = remainder;
      }
    }
    resolveTask();
  }
  function jobPanel() {
    const key = [
      job,
      storage(),
      task,
      zone,
      branch,
      seenOnce,
      signal,
      staff.state,
      regular < 0 ? -1 : regular < 4.1 ? 0 : regular < deliveryTime.district ? 1 : 2,
      number
    ].join();
    if (key !== painted) {
      painted = key;
      let code, title, desc, first;
      switch (job) {
        case 'first':
          code = 'ЛИНИЯ 01   /   ПРИЁМКА';
          title = 'К‑17 идёт вторым';
          desc = 'Первый груз уйдёт в район 12. Следом придёт жёлтый кейс без накладной.';
          break;
        case 'incoming':
          code = 'К-17   /   ПРИЁМКА';
          title = 'Кейс на линии';
          desc = signal === 'pending'
            ? 'Оператор восстанавливает освещение.'
            : 'Сканер считывает маркировку. Отправления без документов проверяет оператор в жёлтой каске.';
          break;
        case 'hold':
          code = 'К-17   /   НЕТ ДОКУМЕНТОВ';
          if (scannerReady()) {
            title = 'Сканер свободен';
            desc = 'Оператор отвлечён. Нажми на панель сканера, чтобы перехватить К‑17.';
          } else if (staff.state === 'inspect') {
            title = 'Ручная проверка';
            desc = 'Оператор проверяет кейс у сканера. Если он отклонит груз, тот останется в №09.';
          } else {
            title = staff.state === 'rise' ? 'Оператор встаёт' : 'Оператор идёт к сканеру';
            desc = 'К‑17 ждёт ручной проверки.';
          }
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
          code = 'К-17   /   ХРАНИЛИЩЕ №09';
          if (storage()==='stored') {
            title = 'Кейс в стеллаже';
            desc = zone ? 'Запроси К‑17 на пульте острова' : 'Найди вход в №09';
            if (zone && !task) first = ['Запросить К‑17', () => order('request')];
          } else if (canOrderPickup()) {
            const returning = storage()==='returning';
            title = returning ? 'Выдача К‑17' : zone ? 'Приёмник №09' : 'Кейс в хранилище';
            if (!zone) desc = 'Найди вход в №09';
            else if (returning) desc = task==='take' ? 'Рэн заберёт кейс после подъёма' : 'Выбери кейс или приёмник';
            else desc = requested ? 'К‑17 ждёт на приёмнике' : 'Забери К‑17 до закрытия захвата';
            if (zone && !task) first = ['Забрать кейс', () => order('take')];
          } else {
            title = 'Кейс на хранение';
            desc = 'Дождись остановки каретки';
          }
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
      const auto = regular >= 0 && !finished();
      const flow = auto
        ? 'М-' +
          (24 + number) +
          '  ·  ' +
          (regular < 4.1 ? 'Автопроверка' : regular < deliveryTime.district ? 'В район 12' : 'Доставлено в район 12')
        : finished()
          ? 'Смена завершена'
          : signal === 'pending'
            ? 'Оператор у генератора'
            : job === 'hold'
              ? 'Оператор у линии'
              : 'К-17  ·  Без накладной';
      panel = {code, title, desc, first, flow, restoring:signal === 'pending'};
    }
    return panel;
  }

  function hud() {
    const {dx,dy,zoom} = camera.manual;
    const waiting = waitingForCase();
    return {
      waiting, destination:waiting ? 'Ждёт К‑17' : selection()?.label,
      selecting: selecting() ? walkHoldLabel(!!aim) : '',
      canToggleQuiet:ren.canToggle(), canResume: memory.canResume, canStop: !inTransit(),
      threat:threat(), finished:finished(), panel:jobPanel(), job, message:time < messageUntil ? message : '', low, dark, paused:!run, muted,
      time:Math.floor(time), zone:camera.weight(1)>.5 ? 1 : 0,
      hidden:hidden(), visible, moving:steps.length>0, manual:zoom!==1 || dx!==0 || dy!==0,
      breakerNearby:!zone && Math.hypot(pos[0]-controls.cut[0],pos[1]-controls.cut[1])<=1,
      breakerLocked:signal!=='ready',
      canCut:canCut() && task !== 'cut'
    };
  }
  let pointer, litKey, litAt;
  const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  function availableLights(queue,freight) {
    const show = camera.settled && !finished() && !inTransit() && !selecting();
    const drag = input.drag;
    const p = drag ? (drag.kind==='pending' ? drag.start : undefined) : pointer;
    const over = show && !choice && p && !selfAt(p) ? targetAt(pixels(p)) : undefined;
    const targetKey = choice?.key ?? over;
    const now = performance.now();
    let focus;
    const active = task || (steps.length && traversal);
    const keys = zone ? ['request','take','rail','vent','bridge']
      : ['cut','scan','exit','rail','vent','bridge','hole'];
    for (const key of show ? keys : []) {
      if (choice && key!==choice.key) continue;
      if (key===active || !enabled(key)) continue;
      // The scanner panel and the crawl opening share one face.
      if (key==='hole' && (hidden() || (scannerReady() && targetKey!=='hole'))) continue;
      if (key==='scan' && targetKey==='hole') continue;
      // A quick tap keeps its glint under the arc even between render frames.
      let phase;
      if (key===targetKey) {
        focus = key;
        if (key!==litKey) litAt = now;
        phase = reducedMotion?.matches ? 1 : Math.min(1,(now-litAt)/460);
      }
      const target = anchor(key);
      const paint = () => paintAvailable(g,key,target,loc,time,freight,phase);
      // Paint after raised hardware, before a character in front of it.
      if (key==='take' || key==='cut') queue.add(point(target.cell),paint);
      else paint();
    }
    litKey = focus;
    const cursor = focus && !choice ? 'pointer' : '';
    if (c.style && c.style.cursor!==cursor) c.style.cursor = cursor;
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
  function conveyor(frame, queue) {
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
    if (frame.carriage) deck.part(g,'carriage',frame.carriage);
    const onReceiver = target && target[0]===m.key[0] && target[1]===m.key[1];
    if (target && !onReceiver) deck.part(g,'K_17',target);
    // The entire raised receiver occludes actors behind it, even when empty.
    // Below deck it stays under the grates, behind the shutters and facade.
    const receiver = () => {
      if (queue) deck.part(g,'riser',frame.riser);
      deck.part(g,'jaw_1',frame.farJaw);
      if (onReceiver) deck.part(g,'K_17',target);
      deck.part(g,'jaw1',frame.nearJaw);
    };
    if (queue) queue.add(point(m.key),receiver);
    else receiver();
    if (frame.phase==='stored') deck.part(g,'requestLight');
    if (carton) deck.part(g, 'districtcargo', carton);
    if (behindDoor) shutters();
    if (!retracted) farLeaf();
    deck.part(g,'leaf1',frame.nearLeaf);
    inspectionPane();
  }
  function update(dt) {
    if (dt <= 0 || !run || selecting() || finished()) return;
    const releasing = intercepting();
    advance(dt);
    time += dt;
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
    if (!finished()) security(dt, releasing && job === 'carry');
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
    const freight = freightFrame(job, branch, elapsed, regular, requested);
    const raisedReceiver = front===0 && freight.riser[2]>0;
    if (!raisedReceiver) deck.part(g,'riser',freight.riser);
    deck.sorting(g, dark);
    deck.overlays.forEach((drawCells, i) => {
      g.globalAlpha = i ? reveal : 1 - t;
      if (g.globalAlpha > 0) drawCells(g,visibleCells(i));
    });
    g.globalAlpha = 1;
    const pick = currentChoice();
    const pathSteps = pick?.route ?? steps;
    if (pathSteps.length) {
      const shown = [];
      for (const p of pathSteps) {
        if ((zone ? A : B).has(p.join())) break;
        shown.push(p);
      }
      const route = [pos, ...shown].map(project);
      stroke(route, '#001421aa', 0.135);
      stroke(route, '#8effea', 0.073, [0.17, 0.145]);
      if (shown.length) marker(shown.at(-1), '#70ffdf', 0.16);
    }
    const queue = runner.queue();
    conveyor(freight,raisedReceiver ? queue : null);
    if (!topView) {
      g.globalAlpha = front;
      deck.vaultFront(g, dark);
      g.globalAlpha = 1;
    }
    const actorOpacity = p => hidden() || shaft ? 1 : runner.actorOpacity(pos,p,low);
    function guard(pt, i) {
      if (topView) return marker(pt, '#ff7857', 0.32);
      g.save();
      const opacity = (i ? reveal : 1) * actorOpacity(pt);
      g.globalAlpha = opacity;
      // Fade only the overlapping patrol sprite, keeping its alert above the load.
      if (i && freight.target && freight.target[2] >= 0 && pt[0]+pt[1] >= freight.target[0]+freight.target[1]) {
        const [x,y] = project(freight.target);
        const [gx,gy] = project(pt);
        const dy = gy-y+freight.target[2]+.3;
        const overlap = ease((.79-Math.abs(x-gx))/.44)*ease((dy+.32)/.5)*ease((2.26-dy)/.58);
        g.globalAlpha = Math.min(opacity, (1-.76*overlap)*reveal);
      }
      const npc = patrols[i];
      runner.guard(g, i, pt, time, s, dark, npc);
      g.globalAlpha = opacity;
      awareness(pt,npc,!!(npc.pursuit && !npc.pursuit.lost));
      g.restore();
    }
    function awareness(pt,npc,alert,height=2.23) {
      if (npc.pursuit || npc.visible || npc.sound || alert) {
        const [x,y] = proj(pt);
        const color = alert || npc.pursuit ? '#ff755a' : '#ffd36b';
        const scale = Math.max(1,66/s);
        g.translate(x,y-height);
        g.scale(scale,scale);
        dot(0,0,.2,'#061822',color);
        g.fillStyle = color;
        g.textAlign = 'center';
        g.font = 'bold .32px monospace';
        g.fillText(alert ? '!' : '?',0,.11);
        if (npc.visible && !npc.pursuit && !alert) {
          g.fillStyle = '#061822';
          g.fillRect(-.44,.25,.88,.08);
          g.fillStyle = color;
          g.fillRect(-.44,.25,.88*npc.suspicion,.08);
        }
      }
    }
    const [cx,cy] = observation.lens;
    const [mx,my] = observation.monitor;
    queue.add({x:cx,y:cy},()=>deck.part(g,live()?'cctvLive':'cctv'));
    queue.add({x:mx,y:my},()=>deck.part(g,live()?'tallyLive':'tally'));
    // The moving scanner and pickup guard share the actors' world depth order.
    for (const [part,at] of [[freight.head,freight.optics],['cover',freight.cover]]) {
      queue.add({x:at[0],y:at[1]}, () => deck.part(g,part,at));
    }
    const [gx,gy] = turnstile;
    const opening = ease((1.28-Math.hypot(staff.p[0]-gx,staff.p[1]-gy))/.8);
    for (const dir of [-1,1]) {
      const armY=gy+dir*(.18+.34*opening);
      queue.add({x:gx,y:armY},()=>deck.part(g,'turnArm',[gx,armY,.89]));
    }
    const [bx,by]=controls.disconnect;
    queue.add({x:bx,y:by},()=>deck.part(g,signal==='ready'?'indicator':'indicatorLocked'));
    availableLights(queue,freight);
    queue.add({x:staff.p[0],y:staff.p[1]}, () => worker(actorOpacity(staff.p)));
    guards.forEach((pt,i) => queue.add({x:pt[0],y:pt[1]}, () => guard(pt,i)));
    queue.add({x:pos[0],y:pos[1]}, () => {
      runner.draw(g, {pos, next:steps[0], heading, time, low, dark,
        interception:intercepting() ? {elapsed,pickupStart} : undefined,
        switchedAt:!steps.length && same(pos,controls.cut) && time-switchedAt<scanEnd ? switchedAt : undefined,
        carrying:job==='carry', visible, scale:s, hole, layout:m});
      if (hidden() || shaft) marker(pos, '#74f9ee', .2);
    });
    queue.paint();
    if (!topView && (observer.visible || reporting)) {
      g.save();
      awareness(onMonitor(point(pos)) ? [cx,cy] : staff.p,observer,reporting,onMonitor(point(pos)) ? observation.lens[2]*.866+.78 : 2.23);
      g.restore();
    }
    const selected = !pick && selection();
    badge = selected && viewport ? paintSelection(g,selected,loc,viewport) : undefined;
    if (pick) {
      const {cell,height} = pick.target;
      const [x,y] = loc.project(cell);
      g.save();
      g.setTransform(2,0,0,2,loc.x+x*loc.s,loc.y+(y-height)*loc.s);
      interactionRing(g,{x:0,y:0},walkColor);
      g.restore();
    }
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
  function actionArc() {
    const pick = currentChoice();
    if (!pick || !viewport || !loc) return;
    const {left,top,width,height} = viewport;
    const {cell,height:rise} = pick.target;
    const [x,y] = loc.project(cell);
    const r = c.getBoundingClientRect(), k = r.width/c.width;
    return {...pick,target:{x:r.left+(loc.x+x*loc.s)*k, y:r.top+(loc.y+(y-rise)*loc.s)*k},
      frame:{x:r.left+left*k,y:r.top+top*k,width:width*k,height:height*k}};
  }
  // The pointer preview and the tap share the same projection and hit priority.
  function targetAt([px,py]) {
    const u = (px-loc.x)/loc.s, v = (py-loc.y)/loc.s;
    const near = (pt, h, r) => {
      let [x, y] = loc.project(pt);
      return Math.hypot(u - x, v - y + (topView ? 0 : h)) < r;
    };
    if (badge && selection() && Math.hypot(px-badge.x,py-badge.y)<=badge.radius) return;
    const hit = ({cell,height,radius}) => near(cell,height,radius);
    if (!zone && job === 'hold' && (hit(actions.scan) || near(reader, 1.38, .68))) {
      return 'scan';
    }
    if (zone && storage()==='stored' && hit(actions.request))
      return 'request';
    if (zone && canOrderPickup() && near(m.key,0,.58)) return 'take';
    if (zone && storage()==='returning') {
      // Use the rendered cargo position throughout the descent, travel and lift.
      // Both taps still route to the receiver, never to the rack or carriage.
      const [x,y,z] = freightFrame(job,branch,elapsed,regular,requested).target;
      if (near([x,y],z+.17,.52)) return 'take';
    }
    // The projected rack-side turn is only 0.71 units to the right of K-17.
    if (zone && job === 'vault' && hit(actions.take) &&
        (topView || Math.abs(u-loc.project(m.key)[0]) < .61)) return 'take';
    if (!zone && job === 'carry' && hit(actions.exit)) return 'exit';
    const grate = channel.grates.find(p => near(p,0,.13));
    if (grate && (zone ? B : A).has(grate.join())) return grate;
    if (!zone && hit(actions.cut))
      return 'cut';
    const q = (topView ? [u, v] : [(u + 2 * v) * Math.SQRT1_2, (2 * v - u) * Math.SQRT1_2]).map(Math.round);
    if (!zone && (hit(actions.hole) || same(q, hole))) return 'hole';
    for (let i of [0, 1])
      if ((topView || wide || zone === i) && near(m.vent[i],actions.vent.height,actions.vent.radius))
        return 'vent';
    if (hit(actions.rail) || (!zone && near([-3, -0.5], 0.88, 0.75)))
      return 'rail';
    if (hit(actions.bridge) || hit(actions.bridge.reverse) || (!zone && near([1, -4.5], 0.9, 0.78)))
      return 'bridge';

    return q;
  }
  function tap(e) {
    if (choice) return dismissChoice();
    if (!loc || finished() || intercepting()) return;
    const q = targetAt(pixels(clientPoint(e)));
    if (!q) return;
    if (typeof q==='string') {
      if (q==='scan' && !scannerReady())
        return note(signal === 'spent' ? 'Свет уже восстановлен.' : 'Оператор занят проверкой К‑17.');
      if (q==='cut' && !canCut()) return note(dark ? 'Свет уже выключен.' : 'Автомат заблокирован.');
      return choose(q);
    }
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
    dismissChoice();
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
    pointer = litKey = undefined;
    dismissChoice();
    input.clear();
    clearAim();
    lastBlank = -Infinity;
    menu?.close();
  }
  const input=roomGesture({
    cancel() { clearAim(); lastBlank=-Infinity; },
    steer(p) {
      dismissChoice();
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
    pointer = undefined;
    c.setPointerCapture(e.pointerId);
    const p = clientPoint(e);
    if (input.down(e,p)) return;
    selfCommand = choice ? undefined : selfAt(p);
    if (!selfCommand && !inTransit() && !finished())
      held.start(p, () => input.drag?.kind === 'pending' && !inTransit() && !finished(), e);
  };
  c.onpointermove = (e) => {
    const p = clientPoint(e);
    pointer = e.pointerType!=='touch' && !e.buttons && !input.drag ? p : undefined;
    input.move(e,p);
  };
  c.onpointerleave = () => { pointer = undefined; };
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
    moveTo,
    order,
    home,
    hud,
    actionArc, confirmChoice, dismissChoice,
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
      return { job, storage:storage(), task, guards:patrols.map(p=>({pos:p.pos,heading:p.heading,sound:p.sound,
        suspicion:p.suspicion,visible:p.visible,last:p.pursuit?.last,grip:p.pursuit?.grip})), staff: staff.state, operator: [...staff.p], signal,
        watch:{inside:insidePost(staff.p),heard:observer.sound,live:live(),visible:observer.visible,suspicion:observer.suspicion,reporting}, zone, cam, cover, regular, number, pos, steps, drag:input.drag ?? null, view, loc };
    }
  };
}
