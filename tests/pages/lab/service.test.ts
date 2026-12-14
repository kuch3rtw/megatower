import { expect, test } from 'vitest';
import { Service } from '../../../src/pages/lab/service';
import { Chef } from '../../../src/pages/lab/chef';
import { Visit } from '../../../src/pages/lab/guest';
import { initial, stages } from '../../../src/pages/lab/layout';

function setup() {
  let data: string | null = null;
  const storage = () => ({getItem:() => data,setItem:(_key:string,value:string) => {data = value;}});
  const service = new Service(storage);
  const chef = new Chef(initial);
  const visit = new Visit(initial,stages[0]);
  function run(seconds: number) {
    for (let n = 0; n < seconds*20; n++) service.tick(.05,chef,visit);
  }
  run(8);
  return {service,chef,visit,run,reload:() => new Service(storage)};
}

test('the first diner and takeaway compete for service, and priority can be cancelled', () => {
  const {service,visit,run,reload} = setup();
  const [diner,away] = service.orders;
  expect(diner.seated).toBe(true);
  expect(away.seated).toBe(false);
  service.prioritize(away);
  service.prioritize(away);
  expect(service.next).toBeUndefined();
  service.prioritize(away);
  run(1);
  expect(service.active).toBe(away);
  service.prioritize(diner);
  run(23);
  expect(service.served).toBe(1);
  expect(visit.hasOrder).toBe(true);
  expect(service.active).toBe(diner);
  expect(reload().account.cash).toBe(12);
  run(28);
  expect(service.served).toBe(2);
  expect(visit.hasOrder).toBe(false);
  expect(reload().account.cash).toBe(28);
});

test('waiting diners leave and late cooking pays exactly half once', () => {
  const {service,run,visit} = setup();
  const [diner,away] = service.orders;
  diner.remaining = away.remaining = 1;
  service.prioritize(away);
  run(2);
  expect(service.lost).toBe(1);
  expect(visit.active).toBe(true);
  expect(service.orders).not.toContain(diner);
  run(23);
  expect(service.served).toBe(1);
  expect(service.account.cash).toBe(6);
  run(2);
  expect(service.account.cash).toBe(6);
});

test('prepared vegetables bypass the fridge and sink and apply to one ticket only', () => {
  const {service,chef,run,reload} = setup();
  const [diner,away] = service.orders;
  service.prepare(diner);
  expect(diner.prepared).toBe(false);
  service.account.cash = 4;
  service.prepare(diner);
  service.prepare(diner);
  service.prioritize(diner);
  const prepared = Chef.forecast(initial,stages[0],chef.cell,true);
  expect(prepared.seconds).toBeLessThan(20);
  const steps = new Set<number>();
  for (let i=0;i<400 && !service.served;i++) {
    run(.05);
    steps.add(chef.step);
  }
  expect(service.served).toBe(1);
  expect(steps.has(2) || steps.has(3)).toBe(false);
  expect(reload().account.cash).toBe(16);
  service.prioritize(away);
  run(1);
  service.prepare(away);
  expect(chef.prepared).toBe(false);
  expect(service.account.cash).toBe(16);
});

test('the automatic shift earns upgrades, persists them and never spends twice', () => {
  const {service,run,reload} = setup();
  service.buy('equipment');
  expect(service.rate).toBe(1);
  run(240);
  expect(service.served).toBeGreaterThan(6);
  expect(service.orders.length).toBeLessThanOrEqual(3);
  const balance = service.account.cash;
  expect(balance).toBeGreaterThanOrEqual(72);
  const time = service.orders[0].remaining;
  for (let i=0;i<2;i++) {
    service.buy('tea');
    service.buy('equipment');
  }
  expect(service.orders[0].remaining).toBeCloseTo(time+15);
  expect(reload().account).toEqual({equipment:true,tea:true,cash:balance-72});
  expect(reload().rate).toBe(1.2);
});

test('two guests share the table but only the selected guest gets a bowl', () => {
  const visitors = [new Visit(initial,stages[0]),new Visit(initial,stages[0],1)];
  const service = new Service();
  const chef = new Chef(initial);
  const run = (time:number) => {
    for (let i=0;i<time*20;i++) service.tick(.05,chef,...visitors);
  };
  run(13);
  expect(visitors.every(v => v.hasOrder)).toBe(true);
  expect(visitors[0].seated!.seat).not.toBe(visitors[1].seated!.seat);
  expect(service.orders).toHaveLength(3);
  service.selectGuest(visitors[1]);
  service.startBoil(chef);
  expect(service.next?.visit).toBe(visitors[1]);
  expect(service.next?.parallel).toBe(true);
  for (let i=0;i<1300 && service.served<2;i++) run(.05);
  expect(service.served).toBe(2);
  expect(visitors[1].state).toBe('served');
  expect(visitors[0].state).toBe('waiting');
  run(240);
  expect(service.orders.length).toBeLessThanOrEqual(3);
  expect(service.served).toBeGreaterThan(8);
});

test('one tap overlaps the simmer and wash and saves time without duplicating a serving', () => {
  const {service,chef,run} = setup();
  service.startBoil(chef);
  const stagesSeen:number[] = [];
  let overlap = false;
  for (let i=0;i<440 && !service.served;i++) {
    run(.05);
    if (stagesSeen.at(-1) !== chef.step) stagesSeen.push(chef.step);
    if (chef.frame.wash && chef.frame.boil) {
      expect(chef.frame.bowlOnTable).toBe(false);
      overlap = true;
    }
  }
  expect(overlap).toBe(true);
  expect(stagesSeen).toEqual([-1,0,2,3,0,1,4,5,-1]);
  expect(service.account.cash).toBe(16);
  expect(chef.parallel).toBe(false);
  expect(chef.servings).toBe(1);
});

test('parallel cooking saves time on the original layout, then returns to automatic cooking', () => {
  function cook(parallel:boolean) {
    const chef = new Chef(initial);
    chef.parallel = parallel;
    let elapsed = 0;
    while (!chef.servings && elapsed < 60) {
      chef.tick(.05);
      elapsed += .05;
    }
    expect(chef.servings).toBe(1);
    expect(chef.parallel).toBe(false);
    return elapsed;
  }
  expect(cook(false)-cook(true)).toBeGreaterThan(4);
});

test('a guest tap moves the ticket directly behind the active order and Ren takes it next', () => {
  const visitors = [new Visit(initial,stages[0]),new Visit(initial,stages[0],1)];
  const service = new Service();
  const chef = new Chef(initial);
  for (let i=0;i<260;i++) service.tick(.05,chef,...visitors);
  const [active,away,guest] = service.queue;
  expect(service.active).toBe(active);
  expect(guest.visit).toBe(visitors[1]);
  service.selectGuest(visitors[1]);
  expect(service.queue).toEqual([active,guest,away]);
  service.selectGuest(visitors[1]);
  expect(service.queue).toEqual([active,away,guest]);
  service.selectGuest(visitors[1]);
  for (let i=0;i<600 && !service.served;i++) service.tick(.05,chef,...visitors);
  expect(service.queue[0]).toBe(guest);
  service.tick(.05,chef,...visitors);
  expect(service.active).toBe(guest);
});
