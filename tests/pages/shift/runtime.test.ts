import { expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FrameLoop, type FrameClock } from '../../../src/shared/lib/frame-loop';
import { createSnapshot } from '../../../src/shared/lib/snapshot';
import { Controls, controlState, panel } from '../../../src/features/shift-controls';
import { Game } from '../../../src/entities/shift';

class Clock implements FrameClock {
  private id = 0;
  pending = new Map<number, FrameRequestCallback>();
  request(callback: FrameRequestCallback) {
    this.pending.set(this.id, callback);
    return this.id++;
  }
  cancel(id: number) { this.pending.delete(id); }
  fire(now: number) {
    const callbacks = [...this.pending.values()];
    this.pending.clear();
    callbacks.forEach(callback => callback(now));
  }
}

it('sleeps on pause, coalesces input and discards elapsed idle time on resume', () => {
  const clock = new Clock();
  const elapsed: number[] = [];
  let running = true;
  const loop = new FrameLoop((_, dt) => { elapsed.push(dt); return running; }, clock);
  loop.start();
  clock.fire(100);
  running = false;
  clock.fire(116);
  expect(clock.pending.size).toBe(0);
  loop.invalidate();
  loop.invalidate();
  expect(clock.pending.size).toBe(1);
  running = true;
  clock.fire(10000);
  clock.fire(11000);
  expect(elapsed).toEqual([0, .016, 0, .1]);
  loop.stop();
  loop.invalidate();
  expect(clock.pending.size).toBe(0);
});

it('cancels the very first frame when unmounted before paint', () => {
  const clock = new Clock();
  const render = vi.fn(() => true);
  const loop = new FrameLoop(render, clock);
  loop.start();
  loop.stop();
  clock.fire(100);
  expect(render).not.toHaveBeenCalled();
});

it('does not notify React for identical UI values over 120 simulation frames', () => {
  const g = new Game(['magnet']);
  g.started = true;
  const state = createSnapshot(controlState(g, '', false));
  const listener = vi.fn();
  const unsubscribe = state.subscribe(listener);
  for (let i = 0; i < 120; i++) {
    g.time += 1 / 60;
    state.publish(controlState(g, '', false));
  }
  expect(listener).not.toHaveBeenCalled();
  g.player.toggleQuiet();
  state.publish(controlState(g, '', false));
  expect(listener).toHaveBeenCalledTimes(1);
  unsubscribe();
  state.publish(controlState(g, '', true));
  expect(listener).toHaveBeenCalledTimes(1);
});

it('keeps quiet mode pressed independently of whether it can be toggled', () => {
  const g = new Game();
  g.start();
  function quietButton() {
    panel.publish({ ...controlState(g, '', false), dispatch: vi.fn() });
    return renderToStaticMarkup(createElement(Controls)).match(/<button[^>]*id="quiet"[^>]*>/)?.[0];
  }
  try {
    g.player.quiet = false;
    expect(quietButton()).toContain('aria-pressed="false"');
    expect(quietButton()).not.toContain('disabled');
    g.player.toggleQuiet();
    g.player.hidden = true;
    expect(quietButton()).toContain('aria-pressed="true"');
    expect(quietButton()).toContain('disabled');
    g.player.hidden = false;
    expect(quietButton()).not.toContain('disabled');
    expect(quietButton()).toContain('aria-pressed="true"');
  } finally {
    panel.publish({});
  }
});

it('renders equipped commands, cooldowns and duct controls through the same buttons', () => {
  const g = new Game(['blink']);
  g.started = true;
  g.player.quiet = true;
  g.equipment.ready.blink = 1.5;
  function render() {
    panel.publish({ ...controlState(g, '', false), dispatch: vi.fn() });
    return renderToStaticMarkup(createElement(Controls));
  }
  try {
    const html = render();
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('id="blink" disabled');
    expect(html).toContain('2 с');
    expect(html).not.toContain('id="magnet"');
    g.ventilation.inside = true;
    expect(render()).toContain('К кабелю');
    expect(render()).not.toContain('id="quiet"');
  } finally {
    panel.publish({});
  }
});
