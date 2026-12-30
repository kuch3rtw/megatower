import plan from '../src/pages/shift/sorting/layout.json';
import { freightFrame, storageTime, storagePhase } from '../src/pages/sorting/freight.js';
import { walkStep, WalkMemory, walkPrefix, joinWalk } from '../src/entities/shift/model/walk.ts';
import { gridRoute, cellKey } from '../src/entities/shift/model/grid-route.ts';
import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { depthQueue } from '../src/pages/shift/occlusion.ts';
import { PostObserver, PostGuard } from '../src/entities/shift/model/post-guard.ts';
import { createMission } from '../src/pages/sorting/mission.js';
import * as selection from '../src/pages/sorting/selection.js';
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
    { gridRoute, cellKey, walkStep, WalkMemory, walkPrefix, joinWalk }, view?.actor ?? actor, view?.deck, menu);
  return { ...mission, handlers, c: screen };
}
test('the first carton starts automatically, K-17 is next and a restart resets both clocks',()=>{
  const g=operatorRun();
  for(let run=0;run<2;run++){
    assert.equal(g.hud().time,0);
    assert.equal(g.hud().panel.first,undefined);
    assert.equal(g.snapshot().regular,0);
    g.ticks(42);
    const {job,regular}=g.snapshot();
    const frame=freightFrame(job,'',regular,regular);
    assert(frame.carton && !frame.target);
    assert.equal(frame.head,'opticsPass');
    g.toggleRun();g.ticks(100);
    assert.equal(g.snapshot().regular,regular);
    g.toggleRun();g.ticks(82);
    assert.equal(g.snapshot().job,'first');
    g.ticks(1);
    assert.equal(g.snapshot().job,'incoming');
    assert.equal(g.snapshot().regular,-1);
    assert.equal(g.snapshot().number,1);
    g.ticks(46);
    assert.equal(g.snapshot().job,'hold');
    g.reset();
  }
});

test('routing K-17, operator shifts and extraction via every crossing', () => {
  const { reset, update, snapshot, moveTo, order, toggleLow } = fixture();

  function wait(seconds) {
    for (let i = 0; i < seconds * 30; i++) update(1 / 30);
  }
  reset();

  const states = new Set();
  for (let j = 0; j < 1250; j++) {
    update(1 / 30);
    states.add(snapshot().staff);
  }
  assert.deepEqual([...states], ['sit', 'rise', 'check', 'inspect', 'back', 'sitdown']);
  assert.equal(snapshot().job, 'vault');
  for (let j = 0; j < 2200; j++) {
    update(1 / 30);
    assert.equal(snapshot().staff, 'sit');
  }
  for (const option of ['blackout', 'during', 'bridge', 'rails', 'shaft']) {
    reset();
    assert.equal(snapshot().staff, 'sit');
    if (option === 'blackout' || option === 'during') {
      wait(7.5); // Cross after the patrol passes the junction.
      order('cut');
      wait(option === 'blackout' ? 3.4 : 1.8);
      assert.equal(snapshot().staff,option === 'blackout' ? 'rise' : 'sit');
    }
    wait(option==='blackout'?7.1:option==='during'?8.7:18);
    assert.equal(snapshot().job, 'hold');
    assert.equal(snapshot().regular, -1);
    if (option === 'blackout' || option === 'during') {

      if (option === 'during') wait(1.6);
      order('scan');
      for (let i=0; i<300 && snapshot().job!=='carry'; i++) update(1/30);
      assert.equal(snapshot().job,'carry',option);
      assert.deepEqual(snapshot().pos,[4,5]);
      order('exit');
      wait(8);
      assert.equal(snapshot().job,'done',option);
      continue;
    }
    wait(132);
    assert.equal(snapshot().staff, 'sit');
    assert(snapshot().number > 8);
    // Wait for the patrol to pass, then keep moving instead of standing
    // beside the scanner for 18 seconds after every command.

    wait({bridge:1.5,rails:2.4,shaft:0}[option]);
    function arrive(delay) {
      for (let i=0; i<900 && snapshot().steps.length; i++) update(1/30);
      wait(delay);
      assert.equal(snapshot().steps.length,0);
      assert.notEqual(snapshot().job,'caught',option);
    }
    assert.equal(snapshot().job, 'vault');
    if (option === 'rails') toggleLow();
    assert(moveTo(option === 'bridge' ? [[1, -5]] : option === 'rails' ? [[-3, -1]] : m.vent));
    if (option === 'rails') {
      wait(95/30);
      toggleLow();
    }
    arrive(.4);
    assert.equal(snapshot().zone, 1);
    assert.equal(snapshot().cam, 1);
    assert.equal(snapshot().storage,'stored');
    toggleLow();
    order('request');
    arrive({bridge:10.2,rails:7.5,shaft:6}[option]);
    assert.deepEqual(snapshot().pos,plan.rooms.vault.terminal.approach);
    assert.equal(snapshot().storage,'ready');
    toggleLow();
    assert(moveTo([[-1,-6]]));
    wait(.1);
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
    b = [4, 8];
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
  assert.equal(moveTo([[7,3]]), true);
  assert.equal(moveTo([plan.chair]),false);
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

test('sorting composition follows the usable stage, including compact and side-panel layouts',()=>{
  const game=fixture();
  // CSS stage measurements and approved scale/vertical offset for the five reference frames.
  for(const [w,h,unit,down] of [
    [320,276,24.88718,11],[360,450,32.20036,54],[390,494,34.88372,61],
    [430,582,38.46154,76],[1042.40625,803,74.07749,24]
  ]){
    const left=34,top=128;
    game.setViewport({left,top,width:w*2,height:h*2});
    const {loc}=game.snapshot();
    const [cx,cy]=loc.project([4.25,4.75]);
    assert(Math.abs(loc.s/2-unit)<1e-5);
    assert(Math.abs(loc.x+cx*loc.s-left-w)<1e-7);
    assert(Math.abs(loc.y+cy*loc.s-top-h-2*down)<1e-7);
    for(const cell of [m.lift,plan.controls.disconnect,m.vent[0],[1,-1.5],[-2.5,2]]){
      const [x,y]=loc.project(cell);
      const u=loc.x+x*loc.s-left,v=loc.y+y*loc.s-top;
      assert(Math.min(u,2*w-u,v,2*h-v)>.56*loc.s);
    }
  }
});

test('each area restores its own framing and clears its front on all crossings', () => {
  for (const [out,back] of [
    [[[1,-5]], [[1,0]]],
    [[[-3,-1]], [[-2,2]]],
    [m.vent, [...m.vent].reverse()]
  ]) {
    const {snapshot, moveTo, update, prepareFrame, c, toggleLow, toggleZoom, setViewport} = fixture();
    setViewport({left:0,top:0,width:c.width,height:c.height});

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
        // The 368 × 425 stage places sorting 40 CSS pixels lower. Vault stays centred.
        const shift=axis===1 && zone===0 ? 80 : 0;
        assert(Math.abs((Math.max(...coords)+Math.min(...coords))/2-size/2-shift)<1e-8);
      }
    }
    centred(0);
    for (const [route,zone] of [[out,1],[back,0]]) {
      toggleZoom();
      assert(snapshot().view.zoom>1);
      const passDesk=route===out && out[0][0]===-3;
      if(passDesk) toggleLow();
      assert(moveTo(route));
      let moving = false;
      for(let i=0;i<600;i++){
        if(passDesk && i===185) toggleLow();
        const before = snapshot().cam;
        update(1/60);
        const {cam,cover,steps} = snapshot();
        assert(Math.abs(cam-before)<=5/60+1e-8);
        assert(zone ? cam>=before : cam<=before, `camera reversed at ${snapshot().pos} via ${route}`);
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

test('the breaker requires a walk and stops with the game clock', () => {
  const {hud,order,update,toggleRun,reset,snapshot} = fixture();
  assert(!hud().breakerNearby);
  for(let i=0;i<75;i++) update(.1);
  order('cut');
  assert.equal(snapshot().steps.length,10);
  assert.deepEqual(snapshot().steps.at(-1),plan.controls.cut);
  assert(!hud().dark);
  toggleRun();update(4);
  assert.deepEqual(snapshot().pos,m.lift);
  toggleRun();
  for(let i=0;i<40;i++) update(.1);
  assert.equal(hud().time,11);
  assert(hud().dark && !hud().canCut && hud().breakerLocked && hud().breakerNearby);
  assert.equal(hud().panel.first,undefined);
  update(1.5);
  assert.equal(hud().time,12);
  toggleRun();
  update(4);
  assert.equal(hud().time,12);
  reset();
  assert.equal(hud().job,'first');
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
  function use(cell,height) {
    tap(cell,height);
    assert(game.actionArc(), 'expected an action arc at '+cell);
    game.confirmChoice('use');
  }
  return {...game,send,tap,use,self};
}

test('stop holds the exact position, the line keeps running and only another tap opens the menu',()=>{
  const g=controls();

  g.tap([4,8]);
  g.update(.1);
  const {pos,steps}=g.snapshot();
  assert.equal(g.self(),undefined);
  assert(g.hud().canResume);
  g.update(12.5); g.update(5);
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

test('an invalid command preserves the current or saved walk',()=>{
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
  g.self().resume();
  assert.deepEqual(g.snapshot().steps,steps);
  g.stop();
  g.tap([4,8]);
  assert(!g.hud().canResume);
  assert.deepEqual(g.snapshot().steps.at(-1),[4,8]);
});

test('holding pauses only the preview, preserves a manual pause and appends the chosen leg',()=>{
  vi.useFakeTimers();
  try {
    const g=controls();

    g.moveTo([[6,9]]);
    g.send('down',[4,8]);
    vi.advanceTimersByTime(249);
    g.update(.1);
    const {pos,steps}=g.snapshot();
    assert.equal(pos[0],7.675);
    vi.advanceTimersByTime(1);
    assert(g.hud().selecting);
    g.update(6);
    assert.deepEqual(g.snapshot().pos,pos);
    assert.equal(g.snapshot().job,'first');
    g.send('cancel',[4,8]);
    assert.deepEqual(g.snapshot().steps,steps);
    assert(!g.hud().paused && !g.hud().selecting);
    g.toggleRun();
    g.send('down',[4,8]);
    vi.advanceTimersByTime(250);
    g.send('up',[4,8]);
    assert.deepEqual(g.snapshot().steps.slice(0,steps.length),steps);
    assert.deepEqual(g.snapshot().steps.at(-1),[4,8]);
    g.update(6);
    assert(g.hud().paused);
    assert.deepEqual(g.snapshot().pos,pos);
    g.toggleRun();
    g.update(.1);
    assert(g.snapshot().pos[0]<pos[0]);
  } finally { vi.useRealTimers(); }
});

test('the arc previews without pausing, dismisses and separates walking from switching off',()=>{
  const g=operatorRun();
  g.ticks(94);
  const tap=()=>g.tap(plan.controls.disconnect,1.08);
  const start=g.hud().time;
  tap();
  assert.equal(g.actionArc().key,'cut');
  assert.deepEqual(g.actionArc().route.at(-1),plan.controls.cut);
  g.ticks(10);
  assert(g.hud().time>start);
  assert(!g.hud().moving);
  g.tap([6,8]);
  assert(!g.actionArc() && !g.hud().moving);
  tap();
  g.confirmChoice('dismiss');
  assert(!g.actionArc() && !g.hud().moving);
  tap();
  g.confirmChoice('walk');
  g.ticks(41);
  assert.deepEqual(g.snapshot().pos,plan.controls.cut);
  assert(!g.hud().dark);
  tap();
  assert.equal(g.actionArc().walk,false);
  g.confirmChoice('use');
  assert(!g.actionArc());
  assert(g.hud().dark);
});

test('an open pickup arc cannot reserve the case past the receiver lock',()=>{
  const g=waitWestOfIsland();
  g.prepareFrame();
  g.tap(m.key,.87);
  assert.equal(g.actionArc().key,'take');
  g.ticks(32);
  g.confirmChoice('use');
  assert(!g.actionArc() && !g.hud().moving);
  assert.equal(g.snapshot().storage,'stowing');
});

test('the selected action follows the accepted command and repeated taps keep the exact route',()=>{
  const g=controls();
  const cut=()=>g.use(plan.controls.disconnect,1.08);
  g.tap([6,8]);
  assert.equal(g.hud().destination,undefined);
  cut();
  assert.equal(g.hud().destination,'К электрощиту');
  assert.deepEqual(g.snapshot().steps.at(-1),plan.controls.cut);
  g.update(.1);
  const route=g.snapshot().steps;
  g.tap(plan.controls.disconnect,1.08);
  assert.equal(g.snapshot().steps,route);
  g.toggleRun();g.tap(plan.controls.disconnect,1.08);
  assert.equal(g.snapshot().steps,route);
  g.toggleRun();
  g.tap([6,8]);
  assert.equal(g.hud().destination,undefined);
  g.stop();
  assert(g.hud().canResume);
  cut();
  g.stop();
  assert(!g.hud().canResume);
  assert.equal(g.hud().destination,undefined);
  g.reset();
  for (const [cell,height,text] of [
    [m.vent[0],.1,'К вентиляции'],[[-2.5,2],.54,'К перилам'],
    [[1,-1.5],.5,'К мосту'],[[4,4],.38,'К лазу']
  ]) {
    g.use(cell,height);
    assert.equal(g.hud().destination,text);
    const steps=g.snapshot().steps;
    g.tap(cell,height);
    assert.equal(g.snapshot().steps,steps);
  }
  g.stop();
  assert.equal(g.hud().destination,undefined);
  assert(!g.hud().canResume);
});

test('the first carton leaving does not clear a breaker command or a ventilation route',()=>{
  for(const vent of [false,true]){
    const g=operatorRun();
    g.ticks(94);
    if(vent)g.use(m.vent[0],.1);
    else g.order('cut');
    g.ticks(32);
    assert.equal(g.snapshot().job,'incoming');
    assert.equal(g.hud().destination,vent?'К вентиляции':'К электрощиту');
    if(!vent){
      g.until(s=>s.signal==='pending');
      assert.equal(g.hud().destination,undefined);
    }
    g.reset();
    assert.equal(g.hud().destination,undefined);
  }
});

test('the scanner requires distraction and an interrupted approach never takes the case',()=>{
  const g=operatorRun();
  g.ticks(94);
  g.moveTo([plan.controls.cut]); g.ticks(41);

  for(let i=0;i<55;i++) g.update(.1);
  g.tap([3.48,4],1.22);
  assert(!g.hud().moving);
  assert.equal(g.hud().panel.first,undefined);
  g.order('cut');
  for(let i=0;i<13;i++) g.update(.1);
  g.use([3.48,4],1.22);
  assert.deepEqual(g.snapshot().steps.at(-1),[4,5]);
  g.update(.1);
  g.stop();
  assert.equal(g.self().resume,undefined);
  for(let i=0;i<75;i++) g.update(.1);
  assert.equal(g.snapshot().job,'hold');
  assert.equal(g.snapshot().regular,-1);
});

test('confirming the scanner plays the gesture, advances K-17 and picks up without a second order',()=>{
  const g=controls();
  const ticks = n => { for(let i=0;i<n;i++) g.update(.1); };
  ticks(127); g.order('cut'); ticks(87);
  g.use([3.48,4],1.22);
  assert.equal(g.hud().destination,'К сканеру');
  ticks(24);
  assert.equal(g.snapshot().job,'transfer');
  assert.equal(g.hud().destination,undefined);
  g.toggleRun(); ticks(30); g.toggleRun();
  ticks(18);
  assert.equal(g.snapshot().job,'transfer');
  g.moveTo([[6,5]]);
  ticks(3);
  assert.equal(g.snapshot().job,'carry');
  assert.deepEqual(g.snapshot().pos,[4,5]);
  assert.equal(g.snapshot().staff,'fix');
  assert(g.snapshot().regular>=0);
});

test('resuming a plan never replays a special crossing and keeps the original endpoint',()=>{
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
  g.self().resume();
  assert.deepEqual(g.snapshot().steps,[[7,5]]);
});

test('the turnstile is staff-only, and walking to the breaker does not broadcast a noise',()=>{
  const game=operatorRun();
  game.toggleSound();
  assert(!game.moveTo([plan.chair]));
  game.ticks(75);
  game.use(plan.controls.disconnect,1.08);
  game.ticks(40);
  assert.deepEqual(game.snapshot().pos,plan.controls.cut);
  assert(game.hud().dark);
  for(const guard of game.snapshot().guards) {
    assert.equal(guard.sound,undefined);
    assert.equal(guard.last,undefined);
  }
  game.until(s=>!s.watch.inside);
  assert.deepEqual(game.snapshot().operator.map(Math.round),[4,7]);
});

test('the hatch above the breaker still takes Ren through the shaft',()=>{
  const game=controls();
  game.use(m.vent[0]);
  assert.deepEqual(game.snapshot().steps.slice(-2),m.vent);
});

test('the first rush to the breaker crosses the patrol and cannot guarantee a pickup',()=>{
  const g=operatorRun();
  g.order('cut');
  g.until(s=>s.guards[0].last);
  assert(!g.hud().dark);
  g.until(s=>s.job==='caught');
  g.reset();
  assert(g.hud().canCut && !g.hud().breakerLocked);
});

test('stopping before the breaker leaves the light on and the operator seated',()=>{
  const g=operatorRun();
  g.order('cut');
  g.ticks(5);
  g.stop();
  g.ticks(40);
  assert(!g.hud().dark && g.hud().canCut);
  assert(g.snapshot().watch.live);
  assert(!g.hud().canResume);
});

test('a seated operator sees over the desk, with a safe lift and a low bypass',()=>{
  for(const quiet of [true,false]){
    const g=operatorRun();
    if(quiet) g.toggleLow();
    const seen=(x,y)=>g.visibleCells(0).some(({p})=>p.x===x && p.y===y);
    assert(!seen(...m.lift));
    assert(seen(4,5));
    assert.equal(seen(4,8),!quiet);
    assert(seen(4,7));
    assert.equal(seen(5,7),!quiet);
    g.moveTo([[4,8]]);
    g.until(s=>!s.steps.length);
    g.ticks(5);
    assert.deepEqual(g.snapshot().pos,[4,8]);
    assert(g.snapshot().watch.inside && !g.snapshot().watch.heard);
    assert.equal(g.snapshot().watch.reporting,!quiet);
    assert.equal(!!g.snapshot().guards[0].last,!quiet);
  }
});

test('the operator turns to a nearby step after crossing the turnstile',()=>{
  const g=operatorRun();
  g.ticks(125);
  g.ticks(50);
  g.moveTo([[4,7]]);
  g.until(s=>s.watch.heard);
  assert(!g.snapshot().watch.inside && !g.snapshot().watch.live);
  assert.deepEqual(g.snapshot().watch.heard,{x:4,y:7});
  assert(!g.snapshot().watch.reporting);
  const position=g.snapshot().operator;
  g.ticks(3);
  assert.deepEqual(g.snapshot().operator,position);
  g.until(s=>!s.watch.heard);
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
  assert.equal(game.snapshot().job,'first');
  assert.deepEqual(game.snapshot().guards,fixture().snapshot().guards);
});

test('turning out of view leaves the guard at the last witnessed location and the line keeps running',()=>{
  const game=fixture();
  for(let i=0;i<20;i++) game.update(.1);

  game.moveTo([[6,5]]);
  for(let i=0;i<60 && game.hud().threat!=='Погоня';i++) game.update(.1);
  assert.equal(game.hud().threat,'Погоня');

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
  for(let i=0;i<125;i++)game.update(.1);
  assert.equal(game.snapshot().job,'vault');
});

test('floor highlights sample both posts, update for posture and power, and never advance detection',()=>{
  const game=fixture();
  const cells=i=>game.visibleCells(i).map(({p})=>[p.x,p.y].join());
  const before=game.snapshot().guards;
  assert(cells(0).includes('5,1'));
  assert(cells(1).includes('2,-9'));
  assert(!cells(0).includes('4,1')); // low cargo
  assert(!cells(0).includes('9,3')); // breaker
  game.toggleLow();
  assert(!cells(0).includes('5,1'));

  game.toggleLow();
  assert(cells(0).includes('6,0'));
  assert.deepEqual(game.snapshot().guards,before);
  // One second into the new patrol the low receiver shields the south aisle.
  for(let i=0;i<10;i++) game.update(.1);
  assert(cells(1).includes('0,-6'));
  game.toggleLow();
  assert(!cells(1).includes('0,-6'));
  game.toggleLow();
  for(let i=10;i<75;i++) game.update(.1);
  game.order('cut');
  for(let i=0;i<40;i++) game.update(.1);
  assert(game.hud().dark && !cells(0).includes('6,0'));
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

  const ticks = n => { for(let i=0;i<n;i++) game.update(.1); };
  ticks(236);
  game.moveTo([[1,-5]]);
  ticks(84);
  assert.equal(game.snapshot().zone,1);
  assert.equal(game.snapshot().job,'transfer');
  game.order('take');
  ticks(15);
  assert.equal(game.snapshot().job,'vault');
  assert.equal(game.snapshot().steps.length,0);
  game.order('take');
  ticks(8);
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

test('taps on the channel keep normal move orders, including the former rails',()=>{
  const game=controls();
  for(const p of [...plan.line.channel.grates,plan.line.channel.window]) {
    if(p[1]<0) continue;
    game.reset();
    game.prepareFrame();
    game.tap(p);
    assert.deepEqual(game.snapshot().steps.at(-1),p);
    assert.equal(game.snapshot().staff,'sit');
  }
  game.reset();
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

function drawOrder(order,recordGuard=()=>{}){
  const noop=()=>{};
  return fixture(undefined,{
    context:new Proxy({createRadialGradient:()=>({addColorStop:noop})}, {get:(obj,key)=>obj[key] ?? noop}),
    actor:{queue:depthQueue,hit:()=>false,reset:noop,draw:noop,operator:noop,guard:(g,i)=>{order.push('guard'+i);recordGuard(g,i);},
      actorOpacity:()=>1},
    deck:{shaft:noop,vault:noop,vaultFront:noop,sorting:noop,overlays:[],part:(_,name)=>order.push(name)}
  });
}

test('hover animates once without issuing commands and touch cedes to pan and route hold',()=>{
  vi.useFakeTimers({toFake:['setTimeout','clearTimeout','performance']});
  const paint=vi.spyOn(selection,'paintAvailable');
  try {
    const g=drawOrder([]);
    g.prepareFrame();
    const {loc}=g.snapshot();
    const [x,y]=loc.project(plan.controls.disconnect);
    const mouse={pointerId:1,pointerType:'mouse',button:0,buttons:0,
      clientX:(loc.x+loc.s*x)/2,clientY:(loc.y+loc.s*(y-1.08))/2};
    const touch={...mouse,pointerType:'touch',buttons:1};
    const phase=()=>{
      paint.mockClear();
      g.render();
      return paint.mock.calls.find(([,key])=>key==='cut')?.[6];
    };
    g.c.onpointermove(mouse);
    assert.equal(phase(),0);
    vi.advanceTimersByTime(230);
    g.c.onpointermove(mouse);
    assert.equal(phase(),.5);
    vi.advanceTimersByTime(900);
    assert.equal(phase(),1);
    assert(!g.hud().moving && !g.snapshot().task && !g.actionArc());
    g.c.onpointerleave();
    assert.equal(phase(),undefined);
    g.c.onpointerdown(touch);
    assert.equal(phase(),0);
    g.c.onpointermove({...touch,clientX:touch.clientX-25});
    assert.equal(phase(),undefined);
    g.c.onpointercancel(touch);
    g.reset();g.prepareFrame();
    g.c.onpointerdown(touch);
    assert.equal(phase(),0);
    vi.advanceTimersByTime(250);
    assert(g.hud().selecting);
    assert.equal(phase(),undefined);
    g.c.onpointercancel(touch);
    assert(!g.hud().moving && !g.snapshot().task);
  } finally {paint.mockRestore();vi.useRealTimers();}
});

test('available lights follow the active room and command windows without duplicating a selected target',()=>{
  const paint=vi.spyOn(selection,'paintAvailable');
  const g=drawOrder([]);
  function ticks(n){while(n-->0)g.update(.1);}
  function marks(){
    paint.mockClear();
    g.render();
    return Object.fromEntries(paint.mock.calls.map(([,key,target])=>[key,target.cell]));
  }
  try {
    const first=marks();
    assert.deepEqual(Object.keys(first).sort(),['bridge','cut','hole','rail','vent']);
    assert.deepEqual(first.vent,m.vent[0]);
    ticks(127);
    g.order('cut');
    assert(!marks().cut);
    g.stop();
    assert(marks().cut);
    g.order('cut');
    ticks(87);
    const scan=marks();
    assert.deepEqual(scan.scan,plan.controls.panel);
    assert(!scan.hole && !scan.cut);
    g.order('scan');
    assert(!marks().scan);
    ticks(47);
    assert.deepEqual(marks().exit,m.lift);
    g.reset();
    ticks(355);g.toggleLow();g.moveTo([[-3,-1]]);
    ticks(35);g.toggleLow();ticks(68);
    const stored=marks();
    assert.deepEqual(Object.keys(stored).sort(),['bridge','rail','request','vent']);
    assert.deepEqual(stored.vent,m.vent[1]);
    assert.deepEqual(stored.bridge,[1,-4]);
    g.toggleLow();g.order('request');
    assert(!marks().request);
    ticks(49);
    assert.equal(g.snapshot().storage,'returning');
    assert.deepEqual(marks().take,m.key);
    ticks(58);
    assert.equal(g.snapshot().storage,'ready');
    assert.deepEqual(marks().take,m.key);
    g.order('take');
    assert(!marks().take);
  } finally {paint.mockRestore();}
});

test('the raised case and jaws pass in front of the rear patrol and remain readable from the aisle',()=>{
  const order=[];
  let alpha;
  const g=drawOrder(order,(ctx,i)=>{if(i===1)alpha=ctx.globalAlpha;});
  const ticks=n=>{while(n-->0)g.update(.1);};
  ticks(60);g.moveTo([[1,-5]]);ticks(84);g.moveTo([[-4,-7]]);ticks(181);
  const check=()=>{
    order.length=0;
    assert.equal(g.snapshot().storage,'early');
    g.render();
    assert(order.includes('guard1') && order.includes('K_17'));
    assert(order.indexOf('jaw_1')<order.indexOf('K_17'));
    assert(order.indexOf('K_17')<order.indexOf('jaw1'));
  };
  check();
  assert(order.indexOf('guard1')<order.indexOf('K_17'));
  assert.equal(alpha,1);
  ticks(15);
  check();
  assert(order.indexOf('guard1')>order.indexOf('K_17'));
  assert(alpha>0 && alpha<1);
  ticks(67);
  assert.equal(g.snapshot().storage,'stored');
  order.length=0;
  g.render();
  assert(order.indexOf('guard1')<order.indexOf('riser'));
  assert(order.indexOf('riser')<order.indexOf('jaw1'));
});

test('retracted far leaf is behind both loads and the scanner follows actor depth',()=>{
  const order=[];
  const mission=drawOrder(order);
  const before=(a,b)=>assert(order.includes(a) && order.indexOf(a)<order.indexOf(b),order.join(','));

  const sides=new Set(), loads=new Set();
  const {scanner,scanTravel,crawl:[,row]}=plan.line;
  for(let i=1;i<=40*30;i++){
    mission.update(1/30);
    const {regular,guards}=mission.snapshot();
    const feed=regular>=0?regular:i/30-12.5;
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

function operatorRun() {
  const g=controls();
  function ticks(n) { for(let i=0;i<n;i++) g.update(.1); }
  function until(predicate,limit=350) {
    for(let i=0;i<limit && !predicate(g.snapshot());i++) ticks(1);
    assert(predicate(g.snapshot()),JSON.stringify(g.snapshot()));
  }
  return {...g,ticks,until};
}

test('generator repair is finite, runs once and leads directly to the waiting scanner',()=>{
  const g=operatorRun();
  g.ticks(68);
  g.use(plan.controls.disconnect,1.08); g.ticks(41);
  g.moveTo([m.lift]);
  g.until(s=>s.staff==='fix');
  assert.deepEqual(g.snapshot().operator,plan.controls.restore);
  g.ticks(40);
  g.order('cut');
  g.toggleRun(); g.ticks(100);
  assert.equal(g.snapshot().staff,'fix');
  g.toggleRun();
  g.until(s=>s.signal==='spent',38);
  assert.equal(g.snapshot().staff,'check');
  assert(g.hud().breakerLocked && !g.hud().dark && !g.hud().canCut);
  g.tap(plan.controls.disconnect,1.08);
  assert.match(g.hud().message,/заблокирован/);
  assert(!g.hud().moving);
  assert.equal(g.hud().panel.first,undefined);
  assert.equal(g.hud().panel.second,undefined);
  g.until(s=>{
    assert(s.operator[1]<=6);
    assert.equal(s.job,'hold');
    return s.staff==='inspect';
  });
  assert.deepEqual(g.snapshot().operator,plan.controls.scan);
  g.until(s=>s.job==='vault');
  g.ticks(260);
  assert(g.snapshot().number>=2);
  assert.equal(g.snapshot().staff,'sit');
  assert.equal(g.snapshot().job,'vault');
  g.reset();
  assert.equal(g.snapshot().signal,'ready');
  assert.equal(g.snapshot().regular,0);
});

test('the second parcel finds the operator at the generator or already returning from an early repair',()=>{
  for (const delay of [0,70]) {
    const g=operatorRun();
    g.ticks(delay);g.order('cut');g.ticks(41);
    g.moveTo([m.lift]);
    g.until(s=>s.job==='hold');
    assert.equal(g.snapshot().staff,delay===0 ? 'check' : 'fix');
    g.until(s=>s.job==='vault');
    assert.equal(g.snapshot().staff,'sit');
    assert.equal(g.snapshot().signal,'spent');
  }
});

test('a blackout preempts inspection but cannot reverse a committed delivery',()=>{
  for(const interrupt of [true,false]){
    const g=operatorRun();
    g.ticks(128);g.moveTo([plan.controls.cut]);g.ticks(41);

    g.until(s=>s.staff==='inspect');
    if(!interrupt) g.until(s=>s.job==='transfer');
    g.order('cut');
    g.moveTo([m.lift]);
    if(interrupt){
      g.until(s=>s.staff==='fix');
      assert.equal(g.snapshot().job,'hold');
      assert.deepEqual(g.snapshot().operator,plan.controls.restore);
    } else assert.equal(g.snapshot().job,'transfer');
    g.until(s=>s.job==='vault');
    g.until(s=>s.staff==='sit');
  }
});

test('restoring power cancels an approach but never rolls back a panel press',()=>{
  for(const delay of [46,95,96,97]){
    const g=operatorRun();
    g.ticks(delay===46 ? 127 : delay===97 ? 68 : 62);
    g.order('cut');g.ticks(41);g.ticks(delay);
    g.use(plan.controls.panel,.92);
    assert.deepEqual(g.snapshot().steps.at(-1),plan.controls.scan);
    g.until(s=>s.signal==='spent');
    if(delay>=97) {
      assert.equal(g.snapshot().job,'hold');
      assert(!g.hud().moving && !g.hud().canResume);
      g.moveTo([[4,4]],true);
      g.until(s=>s.job==='vault');
    } else {
      g.until(s=>s.job==='carry');
      assert(g.snapshot().regular>=0);
      if(delay===95) g.ticks(1);
      g.order('exit');
      g.until(s=>s.job==='done');
    }
  }
});

test('one live feed protects the six handoff tiles, not the lift or the crawl space',()=>{
  const g=operatorRun();
  const tiles=()=>g.visibleCells(0).map(({p})=>[p.x,p.y].join());
  const apron=['3,5','4,5','5,5','3,6','4,6','5,6'];
  g.toggleLow();
  assert(g.snapshot().watch.live);
  assert(apron.every(k=>tiles().includes(k)));
  assert(!tiles().includes('8,9') && !tiles().includes('4,4'));
  assert.equal(tiles().length,new Set(tiles()).size);
  g.toggleLow();g.ticks(68);
  g.order('cut');g.ticks(41);
  g.moveTo([m.lift]);
  assert(!g.snapshot().watch.live);
  g.until(s=>s.staff==='fix');
  assert(!tiles().includes('4,5'));
  g.until(s=>s.staff==='sit');
  assert(g.snapshot().watch.live && tiles().includes('4,5'));
  assert(!g.snapshot().guards[0].last);
});

test('same approach leaves a radio sighting only at a staffed post, hiding freezes the report',()=>{
  for (const away of [false,true]) {
    const g=operatorRun();
    g.ticks(128);
    if(away) g.order('cut');
    else g.moveTo([plan.controls.cut]);
    g.ticks(97);
    g.tap([4,5]);
    g.ticks(32);
    const {watch,guards,pos}=g.snapshot();
    assert.deepEqual(pos,[4,5]);
    assert.equal(watch.live,!away);
    assert.equal(watch.reporting,!away);
    assert.equal(g.visibleCells(0).some(({p,high})=>p.x===4&&p.y===5&&high),!away);
    assert.deepEqual(guards[0].last,away?undefined:{x:4,y:5});
    assert.equal(guards[1].last,undefined);
    g.use([4,4],.38);
    g.ticks(11);
    assert(g.hud().hidden);
    assert(!g.snapshot().watch.visible);
    assert.deepEqual(g.snapshot().guards[0].last,guards[0].last);
    g.ticks(130);
    assert.equal(g.snapshot().guards[0].last,undefined);
    assert(g.snapshot().watch.live);
    g.reset();
    assert.deepEqual(g.snapshot().watch,{inside:true,heard:undefined,live:true,visible:false,suspicion:0,reporting:false});
  }
});

test('quiet mode locks in the crawl space and unlocks on leaving without losing the route',()=>{
  const g=operatorRun();
  assert(g.hud().canToggleQuiet);
  g.use([4,4],.38);
  g.until(()=>g.hud().hidden);
  assert(!g.hud().canToggleQuiet);
  const low=g.hud().low;
  g.toggleLow();
  assert.equal(g.hud().low,low);
  g.ticks(80);
  g.tap([4,5]);
  g.ticks(2);
  assert(g.hud().canToggleQuiet);
  const steps=g.snapshot().steps;
  assert(steps.length);
  g.toggleLow();
  assert.equal(g.hud().low,!low);
  assert.equal(g.snapshot().steps,steps);
});

test('the line finishes a delayed case after a call and a retreat into the crawl space',()=>{
  const g=operatorRun();
  g.ticks(68);g.order('cut');g.ticks(41);g.ticks(53);
  g.moveTo([[4,5]]);
  g.until(s=>s.watch.reporting);
  assert.equal(g.snapshot().staff,'check');
  assert.equal(g.snapshot().job,'hold');
  g.moveTo([[4,4]],true);
  g.until(s=>s.job==='vault');
  assert(g.hud().hidden);
  assert.equal(g.snapshot().staff,'sit');
  assert.equal(g.snapshot().guards[0].last,undefined);
  assert(g.snapshot().regular>=0);
});

test('a witness shares patrol sight, identifies a visible theft immediately and never pursues',()=>{
  const worker=new PostObserver({x:4,y:8},Math.PI);
  const guard=new PostGuard(worker.pos,worker.heading);
  const post={clear:(_a,b,quiet)=>b.x!==3 && !(quiet && b.y===5)};
  for(const lit of [true,false]){
    guard.lit=worker.lit=lit;
    for(const quiet of [true,false]){
      for(const [x,y] of [[4,4],[4,5],[3,5],[6,5],[4,9]]){
        const p={x,y};
        assert.equal(worker.seesPoint(post,p,quiet),guard.seesPoint(post,p,quiet));
      }
    }
  }
  assert(!worker.seesPoint(post,{x:4,y:4},false));
  assert(!worker.seesPoint(post,{x:4,y:5},true));
  assert(worker.seesPoint(post,{x:4,y:5},false));
  const target={pos:{x:4,y:5},exposed:true,quiet:false};
  assert(!worker.recognize(post,.01,target,false,false,true));
  assert(!worker.recognize(post,.01,target,true,false,false));
  assert(worker.recognize(post,.01,target,true,false,true));
  assert.equal(worker.pursuit,undefined);
  assert(!worker.recognize(post,.01,{...target,exposed:false},true,false,true));
});

test('reports interrupt drive investigation without exposing a hidden player or restarting reaction',()=>{
  const post={clear:()=>true,open:()=>true,next:(a,b)=>a.x===b.x?undefined:{x:a.x+Math.sign(b.x-a.x),y:a.y}};
  const guard=new PostGuard({x:1,y:2},0);
  assert(guard.listen(post,{x:2,y:2},5,0));
  const target={x:4,y:2};
  for(let i=0;i<20;i++){
    guard.report(target);
    guard.tick(post,.05,{pos:{x:9,y:2},exposed:false,quiet:false});
    assert.deepEqual(guard.pursuit.last,target);
  }
  assert.equal(guard.sound,undefined);
  assert(guard.pos.x>1);
  assert(!guard.visible);
  assert.equal(guard.pursuit.grip,0);
});

test('inspection blocks both post sight and highlighting across the centre seam, but leaves the rack aisle open',()=>{
  const g=fixture();
  const sight=vi.spyOn(PostGuard.prototype,'seesPoint');
  try {
    g.visibleCells(1);
    const post=sight.mock.calls[0][0];
    const guard=new PostGuard({x:-1,y:-7.5},-Math.PI/2);
    for(const quiet of [true,false]){
      for(const y of [-8,-7.5,-7]){
        const target={x:-4,y};
        assert(!post.clear(guard.pos,target,quiet));
        assert(!guard.seesPoint(post,target,quiet));
      }
      assert(post.clear({x:-1,y:-9},{x:-4,y:-9},quiet));
      assert(post.clear({x:-1,y:-6},{x:-4,y:-6},quiet));
      assert(!post.clear({x:-1,y:-9},{x:-4,y:-7},quiet));
    }
    for(let i=0;i<60;i++)g.update(.1);
    const cells=g.visibleCells(1).map(({p})=>[p.x,p.y].join());
    assert(cells.includes('-4,-9'));
    assert(!cells.includes('-4,-7'));
  } finally { sight.mockRestore(); }
});

test('K-17 tap completes the chosen seven- or five-step aisle, even mid-step',()=>{
  vi.useFakeTimers();
  try {
    for(const rack of [true,false]){
      const g=controls();
      const ticks=n=>{ for(let i=0;i<n;i++)g.update(.1); };

      ticks(355);
      g.toggleLow();
      g.use([-2.5,2],.54);
      ticks(35);
      g.toggleLow();
      ticks(68);
      g.prepareFrame();
      g.toggleLow();
      assert.equal(g.snapshot().storage,'stored');
      g.use(plan.rooms.vault.terminal.panel,2.24);
      ticks(49);
      assert.equal(g.snapshot().storage,'returning');
      assert.deepEqual(g.snapshot().pos,plan.rooms.vault.terminal.approach);
      assert.equal(g.snapshot().job,'vault');
      g.moveTo([[-4,-7]]);
      ticks(rack?60:64);
      g.toggleLow();
      const turn=[-1,rack?-9:-6];
      if(rack){
        g.tap(turn);
        assert.deepEqual(g.snapshot().steps.at(-1),turn);
        g.send('down',turn);
        vi.advanceTimersByTime(250);
        assert(g.hud().selecting);
        g.send('up',turn);
      }else g.tap(turn);
      ticks(1);
      g.use(m.key,.87);
      const route=rack
        ? [[-4,-8],[-4,-9],[-3,-9],[-2,-9],[-1,-9],[-1,-8],[-1,-7]]
        : [[-4,-6],[-3,-6],[-2,-6],[-1,-6],[-1,-7]];
      assert.deepEqual(g.snapshot().steps,route);
      ticks(route.length*4);
      assert.equal(g.snapshot().job,'carry');
      assert.deepEqual(g.snapshot().pos,[-1,-7]);
    }
  } finally { vi.useRealTimers(); }
});

test('K-17 stays supported through storage and retrieval while the district line keeps moving',()=>{
  const {lock,parked,release}=storageTime;
  const pose=(t,requested=false)=>freightFrame('vault','vault',t,t%12.5,requested);
  assert.equal(storagePhase(lock-.001),'early');
  assert.equal(storagePhase(lock),'stowing');
  assert.equal(storagePhase(parked),'stored');
  assert.equal(storagePhase(release-.001,true),'returning');
  assert.equal(storagePhase(release,true),'ready');
  assert.deepEqual(pose(parked).target,plan.rooms.vault.rack.slot);
  assert.deepEqual(pose(0,true).target,pose(parked).target);
  assert.deepEqual(pose(900,true).target,pose(0).target);
  for(let i=0;i<1000;i++){
    const t=i/100,f=pose(t);
    const ordinary=freightFrame('carry','scanner',0,t);
    assert.deepEqual(f.carton,ordinary.carton);
    assert.equal(ordinary.target,null);
    assert(f.target.every((v,k)=>Math.abs(v-pose(t+.01).target[k])<.05));
    if(t<4.58)assert(Math.abs(f.riser[2]-f.target[2]-.01)<1e-8);
    else assert.deepEqual(f.carriage,f.target);
    if(t<=release)assert.deepEqual(pose(t,true).target,pose(parked-t).target);
  }
});

test('the clamp cancels an unfinished take, not a walk through the vault',()=>{
  for(const action of ['walk','take']){
    const g=operatorRun();
    g.ticks(70);g.moveTo([[1,-5]]);
    g.ticks(84);g.moveTo([[-1,-5]]);g.ticks(8);g.moveTo([[-4,-7]]);
    g.until(s=>s.storage==='early');
    g.ticks(31);
    if(action==='take')g.order('take');
    else g.moveTo([[-4,-9]]);
    assert(g.snapshot().steps.length);
    g.ticks(1);
    assert.equal(g.snapshot().storage,'stowing');
    assert.equal(g.snapshot().task,'');
    assert.equal(g.snapshot().steps.length===0,action==='take');
    g.order('request');
    assert.equal(g.snapshot().task,'');
  }
});

test('only reaching the panel starts one request, including after stop, pause and restart',()=>{
  const g=operatorRun();
  g.ticks(355);g.toggleLow();g.moveTo([[-3,-1]]);
  g.ticks(35);g.toggleLow();g.ticks(68);g.prepareFrame();
  assert.equal(g.snapshot().storage,'stored');
  g.order('take');
  assert(!g.hud().moving);
  const request=()=>g.use(plan.rooms.vault.terminal.panel,2.24);
  g.toggleLow();request();g.ticks(7);
  assert.equal(g.snapshot().task,'request');
  assert.equal(g.hud().destination,'К пульту');
  const step=g.snapshot().steps[0];
  g.tap(plan.rooms.vault.terminal.panel,2.24);
  assert.deepEqual(g.snapshot().steps[0],step);
  g.stop();g.ticks(1);
  assert.equal(g.snapshot().task,'');
  assert.equal(g.snapshot().storage,'stored');
  request();
  g.until(s=>s.storage==='returning');
  assert.equal(g.hud().destination,undefined);
  assert.deepEqual(g.snapshot().pos,plan.rooms.vault.terminal.approach);
  g.ticks(30);
  g.toggleRun(); const frozen=g.snapshot();
  g.ticks(75);assert.deepEqual(g.snapshot(),frozen);
  g.toggleRun();g.order('request');
  g.ticks(27);
  assert.equal(g.snapshot().storage,'ready');
  g.ticks(135);
  assert.equal(g.snapshot().storage,'ready');
  assert(g.snapshot().number>frozen.number);
  g.reset();
  assert.equal(g.snapshot().storage,undefined);
  assert.equal(g.snapshot().job,'first');
});

function returningCase(){
  const g=operatorRun();
  g.ticks(355);g.toggleLow();g.moveTo([[-3,-1]]);
  g.ticks(35);g.toggleLow();g.ticks(68);g.prepareFrame();
  g.toggleLow();g.order('request');
  g.until(s=>s.storage==='returning');
  return g;
}

test('returning K-17 and the receiver select the same pickup without acquiring it from the rack',()=>{
  const g=returningCase();
  for(let i=0;i<Math.round(storageTime.release*10);i++){
    const [x,y,z]=freightFrame('vault','vault',i/10,0,true).target;
    g.tap([x,y],z+.17);
    assert.equal(g.actionArc()?.key,'take','return tick '+i);
    const pickup=g.actionArc();
    g.confirmChoice('dismiss');
    g.tap(m.key);
    assert.deepEqual(g.actionArc(),pickup);
    g.confirmChoice('dismiss');
    g.ticks(1);
  }
  g.ticks(2);
  assert.equal(g.snapshot().storage,'ready');
  assert(!g.hud().moving);
  g.tap(m.key);
  assert.equal(g.actionArc()?.key,'take');
  g.confirmChoice('use');
  g.until(s=>s.job==='carry',20);
});

test('confirmed pickup waits for the jaws while patrols move and a manual pause freezes both',()=>{
  const g=returningCase();
  g.use(m.key,0);
  assert.equal(g.hud().destination,'За кейсом');
  const route=g.snapshot().steps;
  g.tap(m.key,.87);
  assert.equal(g.snapshot().steps,route);
  g.ticks(20);
  assert(g.hud().waiting && !g.hud().moving);
  const {pos,guards}=g.snapshot();
  assert.equal(Math.abs(pos[0]-m.key[0])+Math.abs(pos[1]-m.key[1]),1);
  g.toggleRun();g.ticks(70);
  assert.deepEqual(g.snapshot().guards,guards);
  assert(g.hud().waiting);
  g.toggleRun();g.ticks(35);
  assert.notDeepEqual(g.snapshot().guards,guards);
  assert.equal(g.snapshot().storage,'returning');
  assert.equal(g.snapshot().task,'take');
  g.ticks(2);
  assert.equal(g.snapshot().job,'carry');
  assert(!g.hud().waiting && !g.hud().destination);
});

test('stopping, redirecting and walk-only all leave the released case on the receiver',()=>{
  for(const action of ['stop','self','redirect','walk']){
    const g=returningCase();
    g.tap(m.key,.87);
    g.confirmChoice(action==='walk'?'walk':'use');
    g.ticks(20);
    assert.equal(g.hud().waiting,action!=='walk');
    if(action==='stop')g.stop();
    if(action==='self')g.self();
    if(action==='redirect')g.tap([-1,-6]);
    assert(!g.hud().waiting && !g.snapshot().task);
    assert(!g.hud().canResume);
    g.ticks(40);
    assert.equal(g.snapshot().storage,'ready');
    if(action==='redirect')assert.deepEqual(g.snapshot().pos,[-1,-6]);
  }
});

function waitWestOfIsland(){
  const g=operatorRun();
  g.ticks(60);g.moveTo([[1,-5]]);
  g.ticks(84);g.moveTo([[-4,-7]]);
  g.until(s=>s.storage==='early');
  assert.deepEqual(g.snapshot().pos,[-4,-7]);
  return g;
}

test('the last open tick permits pickup but arrival exactly at lock cannot take K-17',()=>{
  for(const [delay,expected] of [[11,'carry'],[12,'vault']]){
    const g=waitWestOfIsland();
    g.ticks(delay);g.order('take');
    assert.equal(g.hud().destination,'За кейсом');
    const pickup=g.snapshot().steps;
    g.order('take');
    assert.equal(g.snapshot().steps,pickup);
    assert.equal(pickup.length,5);
    g.ticks(20);
    assert.equal(g.snapshot().job,expected);
    assert.equal(g.hud().destination,undefined);
    if(expected==='vault'){
      assert.equal(g.snapshot().storage,'stowing');
      assert(!g.hud().moving);
    }
  }
});

test('retrieval finishes outside the vault and the same receiver remains ready on return',()=>{
  const g=waitWestOfIsland();
  g.moveTo([plan.rooms.vault.terminal.approach]);
  g.until(s=>s.storage==='stored');
  g.order('request');
  assert.equal(g.snapshot().storage,'returning');
  g.moveTo([[-2,2]]);g.ticks(55);
  assert.equal(g.snapshot().zone,0);
  assert.equal(g.snapshot().storage,'returning');
  g.ticks(8);
  assert.equal(g.snapshot().storage,'ready');
  g.moveTo([[-3,-1]]);g.ticks(25);
  assert.equal(g.snapshot().zone,1);
  assert.equal(g.snapshot().storage,'ready');
});
