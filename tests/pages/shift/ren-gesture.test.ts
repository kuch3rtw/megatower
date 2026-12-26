import { createShiftRen } from '../../../src/pages/shift/runtime/ren';
import { expect, it, vi } from 'vitest';
import { Game, pt } from '../../../src/entities/shift';
import { bindGestures } from '../../../src/pages/shift/runtime/gestures';
import type { View } from '../../../src/pages/shift/runtime/session';

it('keeps the initial Ren target through movement, consumes one tap and ignores cancelled gestures', () => {
  const canvas = Object.assign(new EventTarget(),{ setPointerCapture() {} }) as unknown as HTMLCanvasElement;
  const game = new Game();
  game.start();
  game.player.walk(pt(2,5));
  const hitRen = vi.fn(() => true);
  const tap = vi.fn(), ren = vi.fn();
  const view = {
    camera: { s: .2, pan: vi.fn(), contains: () => true } as unknown as View['camera'],
    hitsVaultReader: () => false, hitsReceiving: () => false,
    hitRen, hit: () => undefined, hitGuard: () => 'patrol' as const,
    screen: () => pt(500,500), floor: () => pt(0,0),
  };
  const state = { game, aim: '' as const, paused: false };
  bindGestures(canvas,state,view,
    {invalidate:vi.fn(),sync:vi.fn(),tap,ren,move:vi.fn(),pressSelf:createShiftRen(state).pressSelf},new AbortController().signal);
  function send(type:string,x=10) {
    canvas.dispatchEvent(Object.assign(new Event('pointer'+type),{pointerId:1,button:0,clientX:x,clientY:20}));
  }
  send('down');
  game.advanceFrame(.2);
  hitRen.mockReturnValue(false);
  send('up',12);
  expect(ren.mock.calls).toEqual([['stop',pt(10,20)]]);
  expect(tap).not.toHaveBeenCalled();
  game.player.interrupt();
  hitRen.mockReturnValue(true);
  send('down');
  send('up');
  expect(ren).toHaveBeenLastCalledWith('menu',pt(10,20));
  send('down');
  send('move',20);
  send('up');
  send('down');
  send('cancel');
  send('up');
  expect(ren).toHaveBeenCalledTimes(2);
  expect(tap).not.toHaveBeenCalled();
  hitRen.mockReturnValue(false);
  send('down');
  send('up');
  expect(tap).toHaveBeenCalledWith(pt(10,20),pt(10,20),'patrol');
});
