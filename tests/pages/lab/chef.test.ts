import { expect, test } from 'vitest';
import { Chef, route } from '../../../src/pages/lab/chef';
import { stages, initial, cells, type Item } from '../../../src/pages/lab/layout';

test('Ren completes two orders facing each station from its work cell', () => {
  const chef = new Chef(initial);
  const seen = new Set<string>();
  for (let i=0;i<1800 && chef.servings<2;i++) {
    chef.tick(1/30);
    const frame = chef.frame;
    if (frame.sprite.startsWith('walk')) continue;
    seen.add([frame.x,frame.y,frame.sprite].join(','));
  }
  expect(chef.servings).toBe(2);
  expect([...seen]).toEqual(expect.arrayContaining([
    '0,1,cook_180','3,1,cook_180','1,1,cook_180','5,1,cook_180','4,1,serve_0',
  ]));
});

test('a rotated fridge changes the approach and a stool forces a detour', () => {
  const items: Item[] = [{kind:'komachi',x:3,y:1,angle:90},{kind:'stool',x:2,y:1,angle:0}];
  const plan = route(items,{x:1,y:1},'komachi')!;
  expect(plan.angle).toBe(270);
  expect(plan.path.at(-1)).toEqual({x:4,y:1});
  expect(plan.path.length).toBe(5);
  for (const p of plan.path) expect(items.flatMap(cells)).not.toContainEqual([p.x,p.y]);
});

test('an inaccessible station stops the shift instead of crossing furniture', () => {
  const chef = new Chef([...initial,{kind:'stool',x:0,y:1,angle:0}]);
  for(let i=0;i<100;i++) chef.tick(.05);
  expect(chef.blocked).toContain('Холодильник');
  expect(chef.cell).toEqual({x:2,y:1});
});

test('Ren can reach the new floor area after expansion and complete a serving', () => {
  for (const [i,room] of stages.entries()) {
    const items = stages.slice(0,i+1).flatMap(stage => stage.additions);
    const chef = new Chef(items, {x:room.columns-1,y:room.rows-1},room);
    for (let t=0;t<1800 && !chef.servings;t++) chef.tick(1/30);
    expect(chef.servings).toBe(1);
  }
});
