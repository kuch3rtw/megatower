import { expect, it } from 'vitest';
import { Diners } from '../../../src/pages/lab/komachi';
import { firstJob } from '../../../src/pages/lab/komachi.json';
import { FirstJob } from '../../../src/pages/home/first-job';
import { walk,rooms } from '../../../src/pages/home/route';

it.each(['morning','lunch','evening','night'])('keeps the solo table reserved throughout %s',service=>{
  const diners=new Diners(service,firstJob.seat);
  const seat=diners.customer!.seated!;
  expect(seat.table.kind).toBe('soloTable');
  diners.tick(10);
  expect(diners.customer!.seated).toBe(seat);
  for(let i=0;i<1200;i++){
    diners.tick(.08);
    expect(diners.customer!.seated).toBe(seat);
    expect(diners.visits.filter(g=>g.seated?.seat===seat.seat)).toHaveLength(1);
  }
});

it('lets Ren approach each speaker from either entrance',()=>{
  for(const [index,at] of [[1,firstJob.cook],[2,firstJob.customer]] as const) {
    for(const exit of rooms[index].exits) expect(walk(rooms[index],exit,at)?.at(-1)).toEqual(at);
  }
});

it('keeps a voluntary lead and a single assignment through a return without the case',()=>{
  const job=new FirstJob();
  expect(job.prompt).toBe('cook');
  job.hearCook();
  expect(job.prompt).toBe('customer');
  expect(job.dialogue('customer').reply).toBe('Берусь');
  job.accept();
  job.hearCook();
  job.returned(false);
  expect(job.objective).toContain('К-17');
  expect(job.dialogue('customer').reply).toBeUndefined();
  expect(job.carrying).toBe(false);
  expect(job.deliver()).toBe(false);
  job.returned(true);
  expect(job.carrying).toBe(true);
  expect(job.prompt).toBe('customer');
  expect(job.objective).toContain('Передать К-17');
  expect(job.dialogue('cook').reply).toBeUndefined();
  expect(job.dialogue('customer').reply).toBe('Передать К-17');
  // Closing the conversation without confirming leaves the case in hand.
  expect(job.carrying).toBe(true);
  expect(job.deliver()).toBe(true);
  expect(job.carrying).toBe(false);
  expect(job.deliver()).toBe(false);
  expect(job.objective).toBe('');
  expect(job.dialogue('customer').reply).toBeUndefined();
});

it('allows a direct conversation and keeps a deferred offer available',()=>{
  const job=new FirstJob();
  expect(job.dialogue('customer').task).toBe('Тихий груз');
  expect(job.objective).toBe('');
  job.accept();
  expect(job.objective).toContain('К-17');
  expect(job.prompt).toBeUndefined();
});

it('recognises the case from an independent warehouse trip',()=>{
  const job=new FirstJob();
  job.returned(true);
  job.hearCook();
  expect(job.dialogue('customer').reply).toBe('Передать К-17');
  expect(job.deliver()).toBe(true);
  expect(job.carrying).toBe(false);
});

it('takes the case, stands, clears Ren, opens the door and never comes back',()=>{
  const diners=new Diners('lunch',firstJob.seat);
  const guest=diners.customer!;
  for(let i=0;i<110;i++) diners.tick(.08);
  expect(diners.walker).toBeDefined();
  guest.takeCase();
  diners.tick(1,true);
  expect(diners.carrier?.sit).toBe(1);
  expect(guest.seated).toBeUndefined();
  let opened=false, crossed=false;
  for(let i=0;i<1000;i++){
    diners.tick(.04);
    const frame=diners.carrier;
    if (!frame) continue;
    if (frame.sit<1) expect(diners.walker).toBeUndefined();
    expect(Math.hypot(frame.x-firstJob.customer.x-.5,frame.y-firstJob.customer.y-.5)).toBeGreaterThan(.85);
    if (frame.y>7) opened ||= guest.door>.95;
    if (frame.y>8) crossed=true;
  }
  expect(opened && crossed).toBe(true);
  expect(diners.carrier).toBeUndefined();
  expect(guest.seated).toBeUndefined();
  expect(guest.door).toBe(0);
});
