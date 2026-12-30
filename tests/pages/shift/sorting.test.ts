import { PostGuard, stepNoise } from '../../../src/entities/shift';
import { RenMotion } from '../../../src/pages/shift/ren-motion';
import { expect,it } from 'vitest';
import {deck,names,planRoute,point,rooms} from '../../../src/pages/shift/sorting/layout';
import plan from '../../../src/pages/shift/sorting/layout.json';

it('connects each sorting station to the lift and both sides of the transfer bridge',()=>{
  const start = point(plan.lift);
  for (const id of names) {
    const room=rooms[id];
    for(const cell of plan.rooms[id].checks){
      const target=point(cell);
      expect(room.open(target),cell.join()).toBe(true);
      expect(deck.route(start,target),cell.join()).toBeDefined();
      expect(deck.route(target,start),cell.join()).toBeDefined();
    }
    for(const cell of room.blocks) expect(room.contains(cell)).toBe(true);
  }
  for(const seam of [plan.bridge,plan.bypass]){
    const [a,b]=seam.map(point);
    expect(deck.route(a,b)).toEqual([b]);
    expect(deck.route(b,a)).toEqual([a]);
  }
  expect(deck.rail?.landings.every(p=>deck.open(p))).toBe(true);
});

it('uses the rail only on the service passage',()=>{
  const [a,b]=deck.rail!.landings;
  const lift=point(plan.lift);
  const exit={x:b.x,y:plan.bypass[1][1]-1};
  const forward=planRoute(lift,exit)!;
  const back=planRoute(exit,lift)!;
  expect(forward[forward.indexOf(b)-1]).toEqual(a);
  expect(back[back.indexOf(a)-1]).toEqual(b);
  expect(planRoute(lift,{x:0,y:-6})).toContainEqual({x:1,y:-1});
});

it('keeps the sorting perimeter open and the bridge edges blocked',()=>{
  expect(plan.rooms.sorting.walls).toEqual([]);
  expect(plan.line).toMatchObject({height:1.17,width:1.12,scanner:3.48});
  for(const [a,b] of plan.closedEdges) expect(deck.canStep(point(a),point(b))).toBe(false);
});

it('advances the same stride with a reused position and immutable coordinates',()=>{
  const run=(reuse:boolean)=>{
    const motion=new RenMotion({loadout:[],armored:false});
    const p={x:1,y:0};
    for(let i=0;i<24;i++){
      p.y=i*.045;
      motion.update(i/60,0,reuse?p:{...p},true);
    }
    return Array.from(motion.bones);
  };
  expect(run(true)).toEqual(run(false));
});

it('keeps every patrol segment on walkable floor',()=>{
  for(const area of names){
    const stops = plan.rooms[area].patrol;
    for(const [i,[x,y]] of stops.entries()){
      const [u,v] = stops[(i+1)%stops.length];
      const length = Math.abs(u-x)+Math.abs(v-y);
      expect(x===u || y===v).toBe(true);
      for(let j=0;j<=length;j++)
        expect(rooms[area].open({x:x+j*Math.sign(u-x),y:y+j*Math.sign(v-y)})).toBe(true);
    }
  }
});


const floor = {open:()=>true, next:()=>undefined, clear:()=>true};

it('uses the same light, recognition, hearing and contact thresholds on a permanent post',()=>{
  const sentry = () => new PostGuard({x:0,y:0},0,10);
  const normal = sentry(), quiet = sentry();
  const target = {pos:{x:0,y:2}, quiet:false, exposed:true};
  expect(normal.range).toBe(5.25);
  expect(normal.spread).toBe(.78);
  normal.lit = false;
  expect(normal.range).toBe(3.2);
  expect(normal.spread).toBe(.39);
  normal.tick(floor,.18,target);
  quiet.tick(floor,.18,{...target,quiet:true});
  expect(normal.suspicion).toBeCloseTo(.5);
  expect(quiet.suspicion).toBeCloseTo(.18/.61);
  normal.tick(floor,.2,{...target,exposed:false});
  expect(normal.suspicion).toBeCloseTo(.5-.2*.82);

  const blocked = {...floor,clear:()=>false};
  const guard = sentry();
  const step = {x:1,y:0};
  expect(guard.listen(floor,step,stepNoise(true),0)).toBe(false);
  expect(guard.listen(blocked,step,stepNoise(false),0)).toBe(false);
  expect(guard.listen(floor,step,stepNoise(false),0)).toBe(true);
  const behind = {...target,pos:{x:0,y:-.45}};
  expect(guard.tick(blocked,.1,behind)).toBeUndefined();
  expect(guard.tick(floor,.1,behind)).toBe('identified');
  expect(guard.sound).toBeUndefined();
  expect(guard.listen(floor,step,stepNoise(false),1)).toBe(false);
  for(let i=0;i<5;i++) guard.tick(floor,.1,behind);
  expect(guard.pursuit?.grip).toBeCloseTo(.1);
  guard.tick(blocked,.1,behind);
  expect(guard.pursuit?.grip).toBe(0);
});

it('keeps both inspection aisles and all four pickup sides connected to every entrance',()=>{
  const vault=rooms.vault;
  const {terminal,fixtures}=plan.rooms.vault;
  const consoleCell=point(terminal.approach);
  const pickup=point([-1,-7]);
  expect(terminal.panel).toEqual([-2,-7]);
  expect(terminal.approach).toEqual([-2,-6]);
  expect(fixtures.receiver).toEqual([0,0,-7,-7]);
  expect(vault.high).toHaveLength(4);
  for(const x of [-3,-2]) for(const y of [-8,-7]){
    expect(vault.high).toContainEqual({x,y});
    expect(vault.open({x,y})).toBe(false);
  }
  for(const entry of [[1,-5],[2,-5],[-3,-1]].map(point)){
    for(const goal of [consoleCell,pickup,point([1,-7]),point([0,-6]),point([0,-8])]){
      expect(vault.route(entry,goal)).toBeDefined();
      expect(vault.route(goal,entry)).toBeDefined();
    }
  }
  for(let x=-4;x<=2;x++) expect(vault.open({x,y:-9})).toBe(true);
  for(const [y,length] of [[-9,7],[-6,5]]){
    const a=point([-4,y]), b=point([-1,y]);
    const steps=[...vault.route(point([-4,-7]),a)!,...vault.route(a,b)!,...vault.route(b,pickup)!];
    expect(steps).toHaveLength(length);
    expect(steps.every(p=>vault.open(p))).toBe(true);
  }
});
