import plan from '../src/pages/shift/sorting/layout.json';
import { freightFrame } from '../src/pages/sorting/freight.js';
import { walkStep, WalkMemory, walkPrefix, joinWalk } from '../src/entities/shift/model/walk.ts';
import { gridRoute, cellKey } from '../src/entities/shift/model/grid-route.ts';
import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { depthQueue } from '../src/pages/shift/occlusion.ts';
import { createMission } from '../src/pages/sorting/mission.js';
const m = JSON.parse(readFileSync(new URL('../src/pages/sorting/layout.json', import.meta.url)));
function fixture(menu,view) {
  const handlers = {};
  const screen = {
    width: 736,
    height: 850,
    getContext: () => view?.context,
    getBoundingClientRect: () => ({ width: 368, height: 425, left: 0, top: 0 }),
    addEventListener(type, fn, opts) {
      handlers[type] = { fn, opts };
    },
    setPointerCapture() {}
  };
  const actor = {hit:()=>false,anchor:()=>({x:0,y:0,scale:1}),reset(){}};
  const mission = createMission({ querySelector: () => screen }, m,
    { gridRoute, cellKey, walkStep, WalkMemory, walkPrefix, joinWalk }, {}, view?.actor ?? actor, view?.deck, menu);
  return { ...mission, handlers, c: screen };
}
test('routing K-17, operator shifts and extraction via every crossing', () => {
  const { reset, startLoad, update, sound, snapshot, moveTo, order, light } = fixture();

  function wait(seconds) {
    for (let i = 0; i < seconds * 30; i++) update(1 / 30);
  }
  reset();
  startLoad();
  const states = new Set();
  for (let j = 0; j < 800; j++) {
    update(1 / 30);
    states.add(snapshot().staff);
  }
  assert.deepEqual([...states], ['sit', 'rise', 'check', 'inspect', 'back', 'sitdown']);
  assert.equal(snapshot().job, 'vault');
  for (let j = 0; j < 2200; j++) {
    update(1 / 30);
    assert.equal(snapshot().staff, 'sit');
  }
  for (const option of ['noise', 'during', 'bridge', 'rails', 'shaft']) {
    reset();
    assert.equal(snapshot().staff, 'sit');
    if (option === 'noise') {
      sound();
      wait(50);
      assert.equal(snapshot().staff, 'fix');
    }
    startLoad();
    wait(5.5);
    assert.equal(snapshot().job, 'hold');
    assert.equal(snapshot().regular, -1);
    if (option === 'during') sound();
    if (option === 'noise' || option === 'during') {
      light();
      wait(option === 'noise' ? 1 : .4);
      order('scan');
      for (let i=0; i<300 && snapshot().job!=='carry'; i++) update(1/30);
      assert.equal(snapshot().job,'carry',option);
      assert.deepEqual(snapshot().pos,[4,5]);
      order('exit');
      wait(8);
      assert.equal(snapshot().job,'done',option);
      continue;
    }
    wait(150);
    assert.equal(snapshot().staff, 'sit');
    assert(snapshot().number > 8);
    // Wait for the patrol to pass, then keep moving instead of standing
    // beside the scanner for 18 seconds after every command.
    light();
    wait({bridge:0,rails:1,shaft:1}[option]);
    function arrive(delay) {
      for (let i=0; i<900 && snapshot().steps.length; i++) update(1/30);
      wait(delay);
      assert.equal(snapshot().steps.length,0);
      assert.notEqual(snapshot().job,'caught',option);
    }
    assert.equal(snapshot().job, 'vault');
    assert(moveTo(option === 'bridge' ? [[1, -5]] : option === 'rails' ? [[-3, -1]] : m.vent));
    arrive(.4);
    assert.equal(snapshot().zone, 1);
    assert.equal(snapshot().cam, 1);
    order('take');
    arrive(.1);
    assert.equal(snapshot().job, 'carry');
    if (snapshot().zone) {
      assert(
        moveTo(option === 'bridge' ? [[1, 0]] : option === 'rails' ? [[-2, 2]] : [m.vent[1], m.vent[0]])
      );
      arrive(.4);
      assert.equal(snapshot().zone, 0);
      assert.equal(snapshot().cam, 0);
    }
    order('exit');
    arrive(.1);
    assert.equal(snapshot().job, 'done');
    assert.deepEqual(snapshot().pos, m.lift);
  }
});
test('single finger route, pan, pinch and mouse', () => {
  const { reset, prepareFrame, snapshot, handlers, c } = fixture();
  const proj = ([x, y]) => [(x - y) * Math.SQRT1_2, ((x + y) * Math.SQRT1_2) / 2];
  for (const type of ['touchstart', 'selectstart', 'dragstart', 'contextmenu']) {
    let stopped = false;
    const { fn, opts } = handlers[type];
    assert.equal(opts.passive, false);
    fn({
      cancelable: true,
      preventDefault() {
        stopped = true;
      }
    });
    assert(stopped);
  }
  function begin() {
    reset();
    prepareFrame();
  }
  function send(action, time, pt, offset = 0, id = 1, pointerType = 'touch', button = 0) {
    const [x, y] = proj(pt);
    const { loc } = snapshot();
    c['onpointer' + action]({
      clientX: (loc.x + loc.s * x) / 2 + offset,
      clientY: (loc.y + loc.s * y) / 2,
      timeStamp: time,
      pointerType,
      button,
      pointerId: id
    });
  }
  const a = [6, 8],
    b = [3, 8];
  begin();
  send('down', 0, a);
  send('up', 115, a, 8);
  assert.deepEqual(snapshot().steps.at(-1), a);
  const before = snapshot().steps.slice();
  send('down', 150, a);
  send('move', 210, a, 10);
  assert.equal(snapshot().drag.kind, 'pan');
  assert(snapshot().view.dx < 0);
  send('up', 950, b);
  assert.deepEqual(snapshot().steps, before);
  begin();
  send('down', 0, a);
  send('move', 250, b);
  send('up', 600, b);
  assert.deepEqual(snapshot().steps.at(-1), b);
  assert.equal(snapshot().view.dx, 0);
  begin();
  send('down', 0, a);
  send('up', 75, b);
  assert.equal(snapshot().steps.length, 0);
  assert(snapshot().view.dx !== 0);
  begin();
  send('down', 0, a);
  send('move', 280, b);
  send('cancel', 300, b);
  assert.equal(snapshot().steps.length, 0);
  assert.equal(snapshot().drag, null);
  begin();
  send('down', 0, a);
  send('move', 270, a);
  send('down', 300, b, 0, 2);
  send('move', 350, b, -50, 2);
  send('up', 500, b, -50, 2);
  send('up', 550, a);
  assert.equal(snapshot().steps.length, 0);
  assert(snapshot().view.zoom > 1);
  begin();
  send('down', 0, a);
  send('move', 300, b);
  send('up', 400, [3, 4]);
  assert.equal(snapshot().steps.length, 0);
  for (let button of [0, 2]) {
    begin();
    send('down', 0, a, 0, 1, 'mouse', button);
    send('up', 80, b, 0, 1, 'mouse', button);
    if (button === 0) assert.deepEqual(snapshot().steps.at(-1), b);
    else assert(snapshot().view.dx !== 0 && snapshot().steps.length === 0);
  }
});

test('sorting keeps the original first turn and walks around both closed bridge edges', () => {
  const {reset, moveTo, snapshot} = fixture();
  reset();
  assert.equal(moveTo([[2,2]]), true);
  assert.deepEqual(snapshot().steps, [
    [7,9], [6,9], [6,8], [6,7], [6,6], [6,5], [6,4],
    [6,3], [5,3], [4,3], [4,2], [3,2], [2,2]
  ]);
  assert.equal(moveTo([[2,-1], [2,-2], [2,-4], [2,-5]]), true);
  assert.deepEqual(snapshot().steps.slice(-9), [
    [2,-1], [1,-1], [1,-2], [2,-2], [2,-3], [2,-4], [1,-4], [1,-5], [2,-5]
  ]);
  assert.equal(moveTo([[7,3]]), false);
  assert.equal(moveTo([m.lift]), true);
  assert.deepEqual(snapshot().steps, []);
});

test('Ren pauses mid-step, switches pace, turns at a cell and stops on a tap', () => {
  const {moveTo, update, snapshot, toggleRun, toggleLow, prepareFrame, c} = fixture();
  prepareFrame();
  moveTo([[6,8]]);
  update(.1);
  assert.deepEqual(snapshot().pos, [7.675,9]);
  toggleRun();
  update(.1);
  assert.deepEqual(snapshot().pos, [7.675,9]);
  toggleRun();
  toggleLow();
  update(.1);
  assert(Math.abs(snapshot().pos[0] - 7.51) < 1e-10);
  toggleLow();
  for (let i=0; i<6; i++) update(.1);
  assert.deepEqual(snapshot().pos, [6,9]);
  update(.1);
  const {pos, loc} = snapshot();
  assert.deepEqual(pos, [6,8.675]);
  const [x,y] = loc.project(pos);
  const tap = {pointerType:'touch', pointerId:1, button:0,
    clientX:(loc.x+loc.s*x)/2, clientY:(loc.y+loc.s*(y-.69))/2};
  c.onpointerdown({...tap, timeStamp:100});
  c.onpointerup({...tap, timeStamp:150});
  update(.1);
  assert.deepEqual(snapshot().steps, []);
  assert.deepEqual(snapshot().pos, pos);
  moveTo([[7,9]]);
  update(.1);
  assert.deepEqual(snapshot().pos, [6,9]);
  update(.1);
  assert.deepEqual(snapshot().pos, [6.325,9]);
});

test('one frame finishes at most one segment and gait uses actual travel', () => {
  const to = {x:4,y:3};
  const step = walkStep({x:0,y:0}, to, .2, 4.6);
  assert.equal(step.arrived,false);
  assert.equal(step.distance,.2*4.6);
  assert.equal(step.heading,Math.atan2(4,3));
  assert.equal(Math.hypot(step.pos.x,step.pos.y),step.distance);
  const end = walkStep({x:4,y:2.875},to,.1,3.25);
  assert.deepEqual(end,{pos:to,distance:.125,heading:0,arrived:true});
  assert.equal(walkStep(to,to,0,3.25).distance,0);
});

test('each area centres its own projected floor and clears its front on all crossings', () => {
  for (const [out,back] of [
    [[[1,-5]], [[1,0]]],
    [[[-3,-1]], [[-2,2]]],
    [m.vent, [...m.vent].reverse()]
  ]) {
    const {snapshot, moveTo, update, prepareFrame, c, light} = fixture();
    light();
    if (out === m.vent) for (let i=0;i<330;i++) update(1/60);
    function centred(zone) {
      prepareFrame();
      const {loc, cam, cover, view} = snapshot();
      assert.equal(cam,zone);
      assert.equal(cover,1-zone);
      assert.equal(view.zoom,1);
      const [u,v] = loc.project([-2.5,2]);
      const x = loc.x+u*loc.s, y = loc.y+(v-.54)*loc.s;
      assert(Math.min(x,c.width-x,y,c.height-y) >= .56*loc.s-1e-8);
      const points = (zone ? m.store : m.room).flatMap(([a,b,d,e]) =>
        [a-.5,b+.5].flatMap(x => [d-.5,e+.5].map(y => loc.project([x,y]))));
      for (const [axis,offset,size] of [[0,loc.x,c.width],[1,loc.y,c.height]]) {
        const coords = points.map(p => offset+p[axis]*loc.s);
        assert(Math.abs(Math.max(...coords)+Math.min(...coords)-size)<1e-8);
      }
    }
    centred(0);
    for (const [route,zone] of [[out,1],[back,0]]) {
      assert(moveTo(route));
      let moving = false;
      for(let i=0;i<600;i++){
        const before = snapshot().cam;
        update(1/60);
        const {cam,cover,steps} = snapshot();
        assert(Math.abs(cam-before)<=5/60+1e-8);
        assert(Math.abs(cover-Math.max(0,1-cam*1.25))<1e-8);
        moving ||= cover>0 && cover<1;
        if(!steps.length && cam===zone) break;
      }
      assert(moving);
      centred(zone);
    }
  }
});

test('fullscreen viewport keeps the same target under a zoom, with HUD to the side', () => {
  const {setViewport, toggleZoom, home, prepareFrame, snapshot, c} = fixture();
  const box = {left:20,top:24,width:480,height:600};
  setViewport(box);
  const x = box.left + box.width/2, y = box.top + box.height/2;
  const before = snapshot().loc;
  toggleZoom();
  const after = snapshot().loc;
  assert(after.s > before.s);
  assert(Math.abs((x-before.x)/before.s-(x-after.x)/after.s)<1e-8);
  assert(Math.abs((y-before.y)/before.s-(y-after.y)/after.s)<1e-8);
  home();
  prepareFrame();
  assert.equal(snapshot().loc.s,before.s);
  const [u,v] = before.project([6,8]);
  const event = {clientX:(before.x+u*before.s)/2,clientY:(before.y+v*before.s)/2,
    pointerId:1, button:0, pointerType:'touch'};
  c.onpointerdown({...event,timeStamp:50});
  c.onpointerup({...event,timeStamp:90});
  assert.deepEqual(snapshot().steps.at(-1),[6,8]);
});

test('sorting HUD keeps the noise diversion separate from shield travel and pause', () => {
  const {hud,shift,update,toggleRun,reset} = fixture();
  update(2);
  assert.equal(hud().time,0);
  assert.equal(hud().panel.second[0],'Шум у щита');
  shift();
  assert(hud().cartDisabled);
  update(2);
  assert(!hud().cartDisabled);
  hud().panel.first[1]();
  update(1.5);
  assert.equal(hud().time,1);
  toggleRun();
  update(4);
  assert.equal(hud().time,1);
  reset();
  assert.equal(hud().job,'intro');
});

function controls() {
  let options;
  const game = fixture({open(_anchor, value) { options=value; },close() { options=undefined; }});
  game.setViewport({left:0,top:0,width:game.c.width,height:game.c.height});
  function send(type, cell, height=0, id=1) {
    const {loc} = game.snapshot();
    const [x,y] = loc.project(cell);
    game.c['onpointer'+type]({pointerId:id, button:0, pointerType:'touch', timeStamp:performance.now(),
      clientX:(loc.x+loc.s*x)/2,clientY:(loc.y+loc.s*(y-height))/2});
  }
  function tap(cell,height) {
    send('down',cell,height);
    send('up',cell,height);
  }
  function self() {
    options=undefined;
    tap(game.snapshot().pos,.69);
    return options;
  }
  return {...game,send,tap,self};
}

test('stop holds the exact position, the line keeps running and only another tap opens the menu',()=>{
  const g=controls();
  g.startLoad();
  g.tap([3,8]);
  g.update(.1);
  const {pos,steps}=g.snapshot();
  assert.equal(g.self(),undefined);
  assert(g.hud().canResume);
  g.update(5);
  assert.equal(g.snapshot().job,'hold');
  assert.deepEqual(g.snapshot().pos,pos);
  g.self().toggle();
  assert.equal(g.hud().low,true);
  assert.equal(g.hud().moving,false);
  g.self().resume();
  assert.deepEqual(g.snapshot().steps,steps);
  g.update(.1);
  assert(Math.abs(g.snapshot().pos[0]-7.51)<1e-8);
  g.stop();
  g.self().cancel();
  assert.equal(g.self().resume,undefined);
  assert.equal(g.hud().moving,false);
});

test('a moving press stays a stop if Ren reaches the destination before release',()=>{
  const g=controls();
  g.tap([7,9]);
  g.send('down',m.lift,.69);
  g.update(1);
  g.send('up',m.lift,.69);
  assert.deepEqual(g.snapshot().pos,[7,9]);
  assert.equal(g.hud().canResume,false);
  assert.equal(g.hud().moving,false);
});

test('an invalid command preserves the current or saved walk and the shield can block resumption',()=>{
  const g=controls();
  g.moveTo([[7,5]]);
  g.update(.1);
  const {pos,steps}=g.snapshot();
  assert.equal(g.moveTo([[7,7]]),false);
  assert.deepEqual(g.snapshot().steps,steps);
  assert.deepEqual(g.snapshot().pos,pos);
  g.stop();
  g.tap([7,7]);
  assert(g.hud().canResume);
  g.shift();
  g.update(2);
  g.self().resume();
  assert.equal(g.hud().moving,false);
  assert.match(g.hud().message,/закрыт/);
  g.shift();
  g.update(2);
  g.self().resume();
  assert.deepEqual(g.snapshot().steps,steps);
  g.stop();
  g.tap([3,8]);
  assert(!g.hud().canResume);
  assert.deepEqual(g.snapshot().steps.at(-1),[3,8]);
});

test('holding pauses only the preview, preserves a manual pause and appends the chosen leg',()=>{
  vi.useFakeTimers();
  try {
    const g=controls();
    g.startLoad();
    g.moveTo([[6,9]]);
    g.send('down',[3,8]);
    vi.advanceTimersByTime(249);
    g.update(.1);
    const {pos,steps}=g.snapshot();
    assert.equal(pos[0],7.675);
    vi.advanceTimersByTime(1);
    assert(g.hud().selecting);
    g.update(6);
    assert.deepEqual(g.snapshot().pos,pos);
    assert.equal(g.snapshot().job,'incoming');
    g.send('cancel',[3,8]);
    assert.deepEqual(g.snapshot().steps,steps);
    assert(!g.hud().paused && !g.hud().selecting);
    g.toggleRun();
    g.send('down',[3,8]);
    vi.advanceTimersByTime(250);
    g.send('up',[3,8]);
    assert.deepEqual(g.snapshot().steps.slice(0,steps.length),steps);
    assert.deepEqual(g.snapshot().steps.at(-1),[3,8]);
    g.update(6);
    assert(g.hud().paused);
    assert.deepEqual(g.snapshot().pos,pos);
    g.toggleRun();
    g.update(.1);
    assert(g.snapshot().pos[0]<pos[0]);
  } finally { vi.useRealTimers(); }
});

test('the scanner requires distraction and an interrupted approach never takes the case',()=>{
  const g=controls();
  g.light();
  g.startLoad();
  for(let i=0;i<55;i++) g.update(.1);
  g.tap([3.48,4],1.22);
  assert(!g.hud().moving);
  assert.equal(g.hud().panel.first,undefined);
  g.sound();
  g.tap([3.48,4],1.22);
  assert.deepEqual(g.snapshot().steps.at(-1),[4,5]);
  g.update(.1);
  g.stop();
  assert.equal(g.self().resume,undefined);
  for(let i=0;i<75;i++) g.update(.1);
  assert.equal(g.snapshot().job,'hold');
  assert.equal(g.snapshot().regular,-1);
});

test('one scanner tap plays the gesture, advances K-17 and picks up without a second order',()=>{
  const g=controls();
  const ticks = n => { for(let i=0;i<n;i++) g.update(.1); };
  g.light(); g.sound(); ticks(2); g.startLoad(); ticks(71);
  g.tap([3.48,4],1.22);
  ticks(32);
  assert.equal(g.snapshot().job,'transfer');
  g.toggleRun(); ticks(30); g.toggleRun();
  ticks(18);
  assert.equal(g.snapshot().job,'transfer');
  g.moveTo([[6,5]]);
  ticks(3);
  assert.equal(g.snapshot().job,'carry');
  assert.deepEqual(g.snapshot().pos,[4,5]);
  assert.equal(g.snapshot().staff,'back');
  assert(g.snapshot().regular>=0);
});

test('resuming a plan never replays a special crossing or cuts through a shield',()=>{
  const g=controls();
  g.moveTo(m.vent);
  g.update(.1);
  g.stop();
  assert.equal(g.self().resume,undefined);
  g.reset();
  assert(g.moveTo([[6,5]]));
  for(let i=0;i<80 && g.hud().moving;i++) g.update(.1);
  assert.deepEqual(g.snapshot().pos,[6,5]);
  assert(g.moveTo([[7,5]]));
  g.update(.2);
  assert.deepEqual(g.snapshot().pos,[6.65,5]);
  g.stop();
  g.shift();
  g.update(2);
  g.self().resume();
  assert.equal(g.hud().moving,false);
  assert(g.moveTo([[6,5]]));
  assert.deepEqual(g.snapshot().steps,[[6,5]]);
});

test('muting does not silence the drive for a guard and a noise is not a sighting',()=>{
  const game=fixture();
  game.toggleSound();
  game.sound();
  const first=game.snapshot().guards;
  assert.deepEqual(first[0].sound,{x:6,y:3});
  assert.equal(first[1].sound,undefined);
  assert.equal(first[0].last,undefined);
  game.toggleRun();
  game.update(1);
  assert.deepEqual(game.snapshot().guards,first);
  game.toggleRun();
  for(let i=0;i<80;i++) game.update(.05);
  const investigating=game.snapshot().guards[0];
  assert.deepEqual(investigating.pos,first[0].sound);
  assert.equal(investigating.last,undefined);
  for(let i=0;i<90;i++) game.update(.05);
  const resumed=game.snapshot().guards[0];
  assert.equal(resumed.sound,undefined);
  assert.notDeepEqual(resumed.pos,investigating.pos);
  assert.equal(resumed.last,undefined);
});

test('the patrol recognises, reacts, then holds Ren before detention, even without drawing',()=>{
  const game=fixture();
  game.moveTo([[6,5]]);
  const states=new Set();
  for(let i=0;i<120;i++){
    game.update(.05);
    if(game.hud().threat) states.add(game.hud().threat);
    if(game.snapshot().job==='caught') break;
  }
  assert.deepEqual([...states],['На виду','Погоня','Захват']);
  assert.equal(game.snapshot().job,'caught');
  assert.equal(game.hud().moving,false);
  const end=game.snapshot().guards;
  game.update(1);
  assert.deepEqual(game.snapshot().guards,end);
  game.hud().panel.first[1]();
  assert.equal(game.snapshot().job,'intro');
  assert.deepEqual(game.snapshot().guards,fixture().snapshot().guards);
});

test('turning out of view leaves the guard at the last witnessed location and the line keeps running',()=>{
  const game=fixture();
  game.startLoad();
  game.moveTo([[6,5]]);
  for(let i=0;i<60 && game.hud().threat!=='Погоня';i++) game.update(.1);
  assert.equal(game.hud().threat,'Погоня');
  game.light();
  game.moveTo([m.lift]);
  let last;
  for(let i=0;i<220;i++){
    game.update(.1);
    const guard=game.snapshot().guards[0];
    if(game.hud().threat==='Ищет Рэна'){
      last ??= guard.last;
      assert.deepEqual(guard.last,last);
    }
  }
  assert(last);
  assert.notDeepEqual([last.x,last.y],m.lift);
  assert.equal(game.snapshot().guards[0].last,undefined);
  assert.deepEqual(game.snapshot().pos,m.lift);
  assert.equal(game.snapshot().job,'vault');
});

test('floor highlights sample both posts, update for posture and power, and never advance detection',()=>{
  const game=fixture();
  const cells=i=>game.visibleCells(i).map(({p})=>[p.x,p.y].join());
  const before=game.snapshot().guards;
  assert(cells(0).includes('5,1'));
  assert(cells(1).includes('1,-7'));
  assert(!cells(0).includes('4,1')); // low cargo
  assert(!cells(0).includes('7,3')); // shield
  game.toggleLow();
  assert(!cells(0).includes('5,1'));
  assert(!cells(1).includes('1,-7'));
  game.toggleLow();
  assert(cells(0).includes('6,0'));
  game.light();
  assert(!cells(0).includes('6,0'));
  assert.deepEqual(game.snapshot().guards,before);
});

test('sight tiles turn red on pursuit, not on the first glimpse or in the other room',()=>{
  const game=fixture();
  game.moveTo([[6,5]]);
  for(let i=0;i<60 && game.hud().threat!=='На виду';i++) game.update(.05);
  assert.equal(game.hud().threat,'На виду');
  assert(game.visibleCells(0).some(({p,high})=>p.x===6 && p.y===5 && !high));
  for(let i=0;i<15 && game.hud().threat!=='Погоня';i++) game.update(.05);
  assert.equal(game.hud().threat,'Погоня');
  assert(game.visibleCells(0).some(({p,high})=>p.x===6 && p.y===5 && high));
  assert(game.visibleCells(1).every(c=>!c.high));
  game.light();
  game.moveTo([m.lift]);
  for(let i=0;i<80 && game.hud().threat!=='Ищет Рэна';i++) game.update(.05);
  assert.equal(game.hud().threat,'Ищет Рэна');
  assert(game.visibleCells(0).every(c=>!c.high));
});

test('both loads board before lowering and clear the platform before its return', () => {
  for (const kind of ['target','carton']) {
    const incoming = s => kind === 'target' ? freightFrame('incoming','',s,-1) : freightFrame('vault','vault',0,s);
    const forward = s => kind === 'target' ? freightFrame('transfer','vault',s,-1) : incoming(4.1+s);
    for (let i=0; i<=130; i++) {
      const frame = incoming(i/100);
      assert.deepEqual(frame[kind], frame.carrier);
    }
    assert(incoming(2.4)[kind][0] > 1.93);
    assert.equal(incoming(3.1).carrier[2], .09);
    assert.equal(incoming(3.1)[kind][2], 1.17);
    assert.equal(forward(1.9).transfer[2], 1.17);
    for (let i=194; i<=256; i++) {
      const frame = forward(i/100);
      assert(frame[kind].every((v,k) => Math.abs(v-frame.transfer[k]) < 1e-8));
    }
    assert.equal(forward(2.6)[kind][2],plan.line.channel.level);
    assert(forward(3.55)[kind][1] < 3.08);
    assert.equal(forward(4.3).transfer[2],1.17);
  }
});

test('one continuous K-17 pose through the side port, loading and lifting in 09', () => {
  const sample = t => freightFrame('transfer','vault',t,-1);
  let prev = sample(0).target;
  for (let i=1; i<=1080; i++) {
    const {target,riser} = sample(i/100);
    assert(Math.hypot(...target.map((v,k) => v-prev[k])) < .05);
    if (i>=920 && i<=1017) assert.equal(target[2],plan.line.channel.level);
    if (i>=920) assert(Math.abs(riser[2]-target[2]-.01)<1e-8);
    if (i>=1017) assert.deepEqual(target.slice(0,2),[0,-7]);
    prev=target;
  }
  assert.deepEqual(prev,freightFrame('vault','vault',0,0).target);
  assert.deepEqual(freightFrame('vault','vault',0,8).target,prev);
  assert.equal(freightFrame('carry','vault',0,8).target,null);
});

test('the scanner releases forward on the belt and stops above the crawl space', () => {
  const sample = t => freightFrame('transfer','scanner',t,-1).target;
  assert.deepEqual(sample(.8),[3.48,4,1.17]);
  assert(sample(1.2)[0]>3.48 && sample(1.2)[0]<4);
  assert.deepEqual(sample(1.55),[4,4,1.17]);
  assert.deepEqual(sample(2),sample(1.55));
  assert.equal(freightFrame('carry','scanner',0,0).target,null);
});

test('arriving before K-17 does not reset delivery or queue an early pickup', () => {
  const game=fixture();
  game.reset();
  game.light();
  game.startLoad();
  const ticks = n => { for(let i=0;i<n;i++) game.update(.1); };
  ticks(10);
  game.moveTo([[1,-5]]);
  ticks(100);
  game.moveTo([[-1,-5]]);
  ticks(91);
  assert.equal(game.snapshot().zone,1);
  assert.equal(game.snapshot().job,'transfer');
  game.order('take');
  ticks(10);
  assert.equal(game.snapshot().job,'vault');
  assert.equal(game.snapshot().steps.length,0);
  game.order('take');
  ticks(10);
  assert.equal(game.snapshot().job,'carry');
});

test('the vault branch turns exactly once and enters at receiver height on the grid', () => {
  const [turn,wall,inside,receiver]=plan.line.exception;
  assert.deepEqual(turn,[plan.line.junction[0],m.key[1]]);
  assert.deepEqual(receiver,m.key);
  assert.deepEqual(wall,[inside[0]+.5,receiver[1]]);
  assert.equal(inside[1],receiver[1]);
  let turned=false;
  for (const [branch, duration] of [['vault',1080],['scanner',204]]) {
    for (let i=0; i<=duration; i++) {
      const {target:[x,y]} = freightFrame('transfer',branch,i/100,-1);
      if (branch==='scanner') {
        assert(y===4 && x>=3.48 && x<=4);
      } else {
        if (i>=256 && x<turn[0]) turned=true;
        if (turned) assert.equal(y,receiver[1]);
        else if (i>=256) assert.equal(x,turn[0]);
        assert(Math.abs(x-2)>=.9 || Math.abs(y+6)>=.9);
      }
    }
  }
});

test('the external conveyor is visible by panning without expanding the walking floor or switching rooms',()=>{
  const game=controls();
  const turn=plan.line.exception[0];
  const initial=game.snapshot().loc;
  const [x,y]=initial.project(turn);
  assert(initial.x+x*initial.s>game.c.width);
  assert(!game.moveTo([turn.map(Math.round)]));
  game.send('down',[6,1]);
  game.send('move',[0,9]);
  game.send('up',[0,9]);
  game.prepareFrame();
  const {loc,zone,cover,steps}=game.snapshot();
  assert(Math.abs(loc.x+x*loc.s-game.c.width/2)<1);
  assert(loc.y+y*loc.s>0 && loc.y+y*loc.s<game.c.height);
  assert.equal(zone,0);
  assert.equal(cover,1);
  assert.deepEqual(steps,[]);
  game.toggleZoom();
  game.prepareFrame();
  assert.equal(game.snapshot().loc.x,initial.x);
  assert.equal(game.snapshot().loc.s,initial.s);
});

test('the port opens before the leading edge and closes only once K-17 clears the wall',()=>{
  const {channel,exception}=plan.line;
  const wall=exception[1][0]+channel.shutterOffset;
  const phases=new Set();
  for(let i=0;i<=1080;i++) {
    const {target:[x,y,z],portOpen}=freightFrame('transfer','vault',i/100,-1);
    if(i>=256 && i<=1017) assert(z+.48<0);
    if(y===m.key[1] && Math.abs(x-wall)<.54) assert.equal(portOpen,1);
    phases.add(portOpen===0?'closed':portOpen===1?'clear':x>wall?'opening':'closing');
    if(i===1080) assert.equal(portOpen,0);
    const ordinary=freightFrame('vault','vault',0,i/100);
    assert.equal(ordinary.portOpen,0);
    if(i>=667 && i<1025) assert(ordinary.carton[2]+.61<0 || ordinary.carton[0]>7);
  }
  assert.deepEqual([...phases],['closed','opening','clear','closing']);
});

test('pickup guard stays locked on ordinary traffic and opens only for scanner access',()=>{
  const h=plan.line.height;
  assert.equal(freightFrame('hold','',1,-1).cover[2],h);
  assert.equal(freightFrame('transfer','vault',1,-1).cover[2],h);
  assert.equal(freightFrame('transfer','scanner',0,-1).cover[2],h);
  assert(freightFrame('transfer','scanner',.9,-1).cover[2]>h+.48);
  assert.equal(freightFrame('carry','scanner',1,1).cover[2],h);
});

test('taps on the channel keep normal move orders, including the shield crossing',()=>{
  const game=controls();
  for(const p of [...plan.line.channel.grates,plan.line.channel.window]) {
    if(p[1]<0) continue;
    game.reset();
    game.prepareFrame();
    game.tap(p);
    assert.deepEqual(game.snapshot().steps.at(-1),p);
    assert.equal(game.snapshot().staff,'sit');
  }
  game.reset(); game.light();
  for(let i=0;i<10;i++)game.update(.1);
  game.moveTo([[1,-5]]);
  for(let i=0;i<100;i++)game.update(.1);
  game.prepareFrame();
  assert.equal(game.snapshot().zone,1);
  for(const p of plan.line.channel.grates.filter(p=>p[1]<0)){
    game.tap(p);
    assert.deepEqual(game.snapshot().steps.at(-1),p);
  }
});

test('scanner parks before release and district lift carries the parcel below the rim',()=>{
  const {scanner,scanTravel,district,channel,dropDepth}=plan.line;
  const frame = t => freightFrame('vault','vault',0,t);
  assert.equal(frame(3).optics[0],scanner-scanTravel);
  assert.equal(frame(3.65).optics[0],scanner+scanTravel);
  assert.equal(frame(4.1).optics[0],scanner-scanTravel);
  for(let i=934;i<1025;i++){
    const {carton,dispatch}=frame(i/100);
    assert.deepEqual(carton,dispatch);
    assert.deepEqual(carton.slice(0,2),district);
  }
  assert.equal(frame(10.25).carton,null);
  assert.equal(frame(10.25).dispatch[2],channel.level-dropDepth);
  assert.equal(frame(12).dispatch[2],channel.level);
});

test('scanner signals only after the sweep and resets between parcels',()=>{
  const head = t => freightFrame('incoming','',t,-1).head;
  assert.deepEqual([4,4.12,4.27,4.36,4.48].map(head),
    ['optics','opticsReject','optics','opticsReject','optics']);
  assert.equal(freightFrame('hold','',12,-1).head,'opticsReject');
  for(const branch of ['scanner','vault']){
    assert.equal(freightFrame('transfer',branch,.4,-1).head,'opticsReject');
    assert.equal(freightFrame('transfer',branch,1,-1).head,'optics');
    const regular = t => freightFrame('carry',branch,0,t).head;
    assert.deepEqual([0,3.8,4.1,5,6].map(regular),['optics','optics','opticsPass','opticsPass','optics']);
  }
});

test('retracted far leaf is behind both loads and the scanner follows actor depth',()=>{
  const order=[];
  const noop=()=>{};
  const mission=fixture(undefined,{
    context:new Proxy({}, {get:()=>noop}),
    actor:{queue:depthQueue,reset:noop,draw:noop,operator:noop,guard:(_,i)=>order.push('guard'+i),
      actorOpacity:()=>1,shieldOpacity:()=>1},
    deck:{shaft:noop,vault:noop,sorting:noop,overlays:[],part:(_,name)=>order.push(name)}
  });
  const before=(a,b)=>assert(order.includes(a) && order.indexOf(a)<order.indexOf(b),order.join(','));
  mission.startLoad();
  const sides=new Set(), loads=new Set();
  const {scanner,scanTravel,crawl:[,row]}=plan.line;
  for(let i=1;i<=26*30;i++){
    mission.update(1/30);
    const {regular,guards}=mission.snapshot();
    const feed=regular>=0?regular:i/30;
    if(feed<.4 || feed>5.5) continue;
    order.length=0;
    mission.render();
    const load=regular>=0?'districtcargo':'K_17';
    if(feed<1.6){
      loads.add(load);
      before('leaf_1','carrier');
      before('carrier',load);
      before(load,'leaf1');
    }
    const head=order.find(name=>name.startsWith('optics'));
    before(load,head);
    const guard=guards[0].pos;
    if(guard.x+guard.y<scanner+row-scanTravel){
      before('guard0',head);
      sides.add('behind');
    }else if(guard.x+guard.y>scanner+row+scanTravel){
      before(head,'guard0');
      sides.add('front');
    }
  }
  assert.equal(loads.size,2);
  assert.equal(sides.size,2);
});
