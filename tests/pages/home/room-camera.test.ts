import { AreaCamera } from '../../../src/shared/ren/room-camera';
import { expect, it, vi } from 'vitest';
import { bindPointerTap } from '../../../src/shared/lib/pointer-tap';
import { HubCamera, camera, crossing, duration } from '../../../src/pages/home/transit';

it.each([[320,400],[390,610],[844,270]])('keeps the pinched floor under the fingers and releases the view at the door %i×%i', (w,h) => {
  const lens = new HubCamera();
  lens.resize(0,w,h);
  const a = camera(0,undefined,w,h);
  const p = { x:w/2+12, y:(h-42)/2-10 };
  lens.scale(2,p);
  const zoomed = lens.apply(a);
  expect(zoomed.x+12/zoomed.scale).toBeCloseTo(a.x+12/a.scale);
  expect(zoomed.y-10/zoomed.scale).toBeCloseTo(a.y-10/a.scale);
  lens.pan(14,-4);
  const trip = crossing(0,1);
  expect(lens.apply(camera(0,trip,w,h),0).x).toBeCloseTo(lens.apply(a).x);
  trip.elapsed = duration;
  expect(lens.apply(camera(0,trip,w,h),duration)).toEqual(camera(1,undefined,w,h));
});

function setup() {
  const surface = Object.assign(new EventTarget(), {setPointerCapture() {}}) as unknown as HTMLElement;
  const pan = vi.fn(), scale = vi.fn(), tap = vi.fn(), move = vi.fn();
  const select = vi.fn((p:{x:number}) => () => move(p.x));
  bindPointerTap(surface, () => ({commit:tap,select}), vi.fn(), new AbortController().signal,
    {enabled:()=>true, zoom:()=>1.5, pan, scale});
  function send(type:string,x:number,id=1,button=0,pointerType='touch') {
    surface.dispatchEvent(Object.assign(new Event('pointer'+type), {offsetX:x,offsetY:40,
      pointerId:id,isPrimary:id===1,button,pointerType}));
  }
  return {send,pan,scale,tap,move,select};
}

it('pinching after a hold releases both fingers without a route or an extra tap', () => {
  vi.useFakeTimers();
  try {
    const {send,tap,move,scale,select} = setup();
    send('down',20);
    vi.advanceTimersByTime(310);
    expect(select).toHaveBeenCalledOnce();
    send('down',60,2);
    send('move',80,2);
    expect(scale).toHaveBeenCalledWith(2.25,{x:40,y:40},{x:50,y:40});
    send('up',80,2);
    send('up',20);
    expect(tap).not.toHaveBeenCalled();
    expect(move).not.toHaveBeenCalled();
  } finally { vi.useRealTimers(); }
});

it('separates mouse steering from right-button panning and touch swipes', () => {
  const {send,pan,tap,move} = setup();
  for (const [type,button] of [['touch',0],['mouse',2],['mouse',0]] as const) {
    send('down',10,1,button,type);
    send('move',32,1,button,type);
    send('up',35,1,button,type);
  }
  expect(pan.mock.calls).toEqual([[22,0],[22,0]]);
  expect(move.mock.calls).toEqual([[35]]);
  expect(tap).not.toHaveBeenCalled();
});

it('drags the fitted hub at 1× and keeps the offset through a layout refresh until reset', () => {
  const view = new HubCamera();
  view.resize(0,390,610);
  const a = camera(0,undefined,390,610);
  view.pan(62,-55);
  view.resize(0,390,610);
  const b = view.apply(a);
  expect((a.x-b.x)*a.scale).toBeCloseTo(62);
  expect((a.y-b.y)*a.scale).toBeCloseTo(-55);
  expect(view.zoom).toBe(1);
  view.scale(1);
  expect(view.apply(a)).toEqual(a);
});

it('uses a 10 px swipe before 250 ms and steers after 250 ms', () => {
  vi.useFakeTimers();
  try {
    const {send,pan,tap,move,select} = setup();
    send('down',10);
    vi.advanceTimersByTime(249);
    send('move',20);
    vi.advanceTimersByTime(200);
    send('up',20);
    expect(pan.mock.calls).toEqual([[10,0]]);
    expect(select).not.toHaveBeenCalled();
    send('down',10);
    send('move',19);
    vi.advanceTimersByTime(250);
    expect(select).toHaveBeenCalledOnce();
    send('move',70);
    send('up',70);
    expect(pan).toHaveBeenCalledOnce();
    expect(move.mock.calls).toEqual([[70]]);
    expect(tap).not.toHaveBeenCalled();
  } finally { vi.useRealTimers(); }
});

it('keeps the anchor when zoom crosses fit and resets from either limit', () => {
  const lens = new HubCamera();
  lens.resize(0,390,610);
  const base = camera(0,undefined,390,610);
  const p = {x:210,y:280};
  for (const [input,expected] of [[4,2.5],[1,1],[.3,.85]]) {
    lens.scale(input,p);
    const view = lens.apply(base);
    expect(lens.zoom).toBe(expected);
    expect(view.x+15/view.scale).toBeCloseTo(base.x+15/base.scale);
    expect(view.y-4/view.scale).toBeCloseTo(base.y-4/base.scale);
  }
  expect(lens.manual).toBe(true);
  lens.pan(25,15);
  lens.scale(1);
  expect(lens.manual).toBe(false);
  expect(lens.apply(base)).toEqual(base);
});

it('focuses successive areas and reverses a partial reveal without changing ownership', () => {
  const areas = [0,1,2].map(n => ({
    centre: {x:n*12,y:n*2}, contains: (x:number) => x===n,
  }));
  const links = [0,1].map(n => ({
    from:n, to:n+1,
    progress: (x:number, route:readonly number[]) =>
      x>n && x<n+1 && route.length ? x-n : undefined,
  }));
  const camera = new AreaCamera(areas,links,{wall:{hiddenIn:1,clearAt:.8}});
  camera.update(.5,[1],.1);
  expect(camera.active).toBe(0);
  expect(camera.frame(390,844,10).x).toBe(6);
  expect(camera.opacity('wall')).toBeCloseTo(.375);
  camera.update(.5,[],.1);
  expect(camera.opacity('wall')).toBe(1);
  for(const n of [1,2,1,0]) {
    camera.update((camera.active+n)/2,[n],.1);
    camera.update(n,[],.1);
    expect(camera.frame(390,844,10)).toEqual({...areas[n].centre,scale:10});
    expect(camera.settled).toBe(true);
  }
});
