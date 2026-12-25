import { expect, it, vi } from 'vitest';
import { bindPointerTap } from '../../src/shared/lib/pointer-tap';

function setup() {
  const surface = Object.assign(new EventTarget(), { setPointerCapture: vi.fn() }) as unknown as HTMLElement;
  const controller = new AbortController();
  const commit = vi.fn(), clear = vi.fn(), begin = vi.fn(() => commit);
  const cancel = bindPointerTap(surface, begin, clear, controller.signal);
  function send(type: string, offsetX = 10, pointerId = 1) {
    surface.dispatchEvent(Object.assign(new Event(type), {
      offsetX, offsetY: 20, pointerId, isPrimary: pointerId === 1, button: 0,
    }));
  }
  return { surface, controller, begin, commit, clear, cancel, send };
}

it('keeps the original target and ignores other pointers until release', () => {
  const { begin, send, commit, clear } = setup();
  send('pointerdown');
  const other = vi.fn();
  begin.mockReturnValue(other);
  send('pointerdown', 80, 2);
  send('pointermove', 150, 2);
  send('pointerup', 90, 2);
  send('pointerup', 16);
  send('lostpointercapture');
  expect(begin.mock.calls).toEqual([[{ x: 10, y: 20 }]]);
  expect(commit).toHaveBeenCalledTimes(1);
  expect(clear).toHaveBeenCalledTimes(1);
  expect(other).not.toHaveBeenCalled();
});

it.each(['pointermove', 'pointerup', 'pointercancel', 'lostpointercapture'])('cancels the press on %s', type => {
  const { send, commit, clear } = setup();
  send('pointerdown');
  send(type, 17);
  send('pointerup');
  expect(commit).not.toHaveBeenCalled();
  expect(clear).toHaveBeenCalledTimes(1);
});

it('cancels on transition and binds once when returning to the same canvas', () => {
  const { surface, controller, send, cancel, commit, clear } = setup();
  send('pointerdown');
  cancel();
  send('pointerup');
  send('pointerdown');
  controller.abort();
  const returned = vi.fn();
  bindPointerTap(surface, () => returned, vi.fn(), new AbortController().signal);
  send('pointerup');
  send('pointerdown');
  send('pointerup');
  expect(clear).toHaveBeenCalledTimes(2);
  expect(commit).not.toHaveBeenCalled();
  expect(returned).toHaveBeenCalledTimes(1);
});
