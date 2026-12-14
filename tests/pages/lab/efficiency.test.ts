import { expect, test } from 'vitest';
import { Chef } from '../../../src/pages/lab/chef';
import { initial, stages, conflict } from '../../../src/pages/lab/layout';

const room = stages[0];
const compact = initial.map(item => item.kind === 'komachi' ? {...item,x:5,y:2,angle:180} : item);

test('kitchen estimates match repeat orders including the return from the counter', () => {
  for (const items of [initial,compact]) {
    expect(items.every((item,i) => !conflict(items,i,item,room))).toBe(true);
    const chef = new Chef(items);
    const forecast = Chef.forecast(items,room,chef.cell);
    expect(forecast.blocked).toBe('');
    expect(forecast.walking).toBeCloseTo(items === initial ? 13.2 : 9.6);
    for (let i=0;i<1000 && !chef.servings;i++) chef.tick(.05);
    expect(chef.servings).toBe(1);
    expect(Chef.forecast(items,room,chef.cell)).toEqual(forecast);
    let elapsed = 0;
    while (chef.servings < 2 && elapsed < 60) {
      chef.tick(.01);
      elapsed += .01;
    }
    expect(chef.servings).toBe(2);
    expect(Math.abs(elapsed - forecast.seconds!)).toBeLessThan(.1);
  }
});

test('a blocked fridge gives a warning instead of a viable route', () => {
  const items = initial.map(item => item.kind === 'komachi' ? {...item,angle:90} : item);
  expect(Chef.forecast(items,room,{x:2,y:1}).blocked).toContain('Холодильник');
});
