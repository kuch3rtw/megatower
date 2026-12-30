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
