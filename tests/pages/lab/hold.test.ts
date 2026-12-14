import { afterEach, expect, test, vi } from 'vitest';
import { FurnitureHold } from '../../../src/pages/lab/hold';

afterEach(() => { vi.useRealTimers(); });

test('a short tap, camera pan or interrupted hold never picks up furniture', () => {
  vi.useFakeTimers();
  const hold = new FurnitureHold();
  const select = vi.fn();
  hold.start(0,0,select);
  vi.advanceTimersByTime(180);
  hold.cancel();
  hold.start(20,30,select);
  expect(hold.move(30,40)).toBe(false);
  vi.advanceTimersByTime(500);
  expect(select).not.toHaveBeenCalled();
});

test('holding through slight pointer jitter selects once and allows dragging', () => {
  vi.useFakeTimers();
  const hold = new FurnitureHold();
  const select = vi.fn();
  hold.start(80,40,select);
  expect(hold.move(83,42)).toBe(true);
  vi.advanceTimersByTime(399);
  expect(select).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(select).toHaveBeenCalledTimes(1);
  expect(hold.move(84,42)).toBe(false);
});
