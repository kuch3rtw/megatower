import { placement } from '../../../src/pages/sorting/deck';
import { project } from '../../../src/pages/shift/projection';
import { origin } from '../../../src/pages/shift/sorting/art';
import plan from '../../../src/pages/shift/sorting/layout.json';
import { expect, it } from 'vitest';
import { poseAt } from '../../../src/pages/sorting/runner';
import layout from '../../../src/pages/sorting/layout.json';
import { deck } from '../../../src/pages/shift/sorting/layout';

const hole = [4,4];
const sample = (pos:number[],next?:number[]) => poseAt({pos,next,hole,layout});

it('binds the mission floor to the cells of the existing Blender depth passes', () => {
  const cells = new Set<string>();
  for (const [a,b,c,d] of [...layout.room,...layout.store,...layout.bridge])
    for(let x=a;x<=b;x++) for(let y=c;y<=d;y++) cells.add([x,y].join());
  expect(new Set(deck.tiles.map(({x,y})=>[x,y].join()))).toEqual(cells);
  const props = [...layout.boxes,...plan.rooms.vault.stock.map(({x,y})=>[x,y]),layout.key,
    [-3,-8],[-2,-8],[-3,-7],[-2,-7],...['power','breaker','post'].flatMap(id=>{
    const [a,b,c,d]=plan.rooms.sorting.fixtures[id as keyof typeof plan.rooms.sorting.fixtures];
    const cells=[];
    for(let x=a;x<=b;x++) for(let y=c;y<=d;y++) cells.push([x,y]);
    return cells;
  })];
  expect(new Set(deck.blocks.map(({x,y})=>[x,y].join()))).toEqual(
    new Set(props.map(([x,y])=>[x,y].join())));
});

it('vaults in either direction only on the segment between rail landings', () => {
  for(const end of layout.rail) {
    expect(sample([-2.5,2],end)).toMatchObject({rail:.5,rise:.94});
    expect(sample([-2.5,2],end).cell).toEqual({x:-2.5,y:2});
  }
  expect(sample([-1.5,2],[-2,2]).rise).toBe(0);
  expect(sample([-3,1.8],[-3,1]).rise).toBe(0);
});

it('keeps the body at the nearest hatch and out of sight inside the duct', () => {
  const [a,b]=layout.vent;
  expect(sample([5.6,-.5],b)).toMatchObject({cell:{x:6,y:0},shaft:true,concealed:false});
  expect(sample([4,-2.5],b).concealed).toBe(true);
  expect(sample([2.4,-4.5],b).cell).toEqual({x:2,y:-5});
  expect(sample([4,-2.5],a).concealed).toBe(true);
  expect(sample(b).rise).toBe(0);
});

it('crawls under the conveyor and comes back out on the opposite side', () => {
  expect(sample([4,3.5],hole).action?.crawl).toBe(.5);
  expect(sample(hole).concealed).toBe(true);
  expect(sample([4,4.5],[4,5]).action?.crawl).toBe(.5);
  expect(sample([4,5]).action).toBeUndefined();
});

it('projects both colour passes onto the same grid as the actor at the bridge', () => {
  for (const id of ['sorting','vault'] as const) {
    const anchor = origin(id);
    const [left,top,w,h] = placement(anchor,plan.raster[0],plan.raster[1]);
    const p = project({x:1,y:-1.5,z:0});
    expect(left+(p.u-anchor.u)*w/plan.raster[0]).toBeCloseTo(2.5*Math.SQRT1_2);
    expect(top+(p.v-anchor.v)*h/plan.raster[1]).toBeCloseTo(-.25*Math.SQRT1_2);
  }
});
