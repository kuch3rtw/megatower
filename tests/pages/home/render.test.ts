import { afterEach, expect, it, vi } from 'vitest';
import { BackdropCache } from '../../../src/pages/home/render/cache';
import { DepthLayers } from '../../../src/pages/home/render/layers';

afterEach(() => vi.unstubAllGlobals());

it('builds a background on demand and repaints only when the door or bowl changes', () => {
  const ctx = {};
  const createElement = vi.fn(() => ({ getContext: () => ctx }));
  vi.stubGlobal('document', { createElement });
  const paint = vi.fn();
  const cache = new BackdropCache({ width: 800, height: 600 }, paint);
  expect(createElement).not.toHaveBeenCalled();
  const first = cache.get();
  expect(first).toMatchObject({ width: 800, height: 600 });
  for (let i = 0; i < 60; i++) expect(cache.get(0, false)).toBe(first);
  expect(cache.get(2, false)).toBe(first);
  expect(cache.get(2, true)).toBe(first);
  expect(cache.get(2, true)).toBe(first);
  expect(paint.mock.calls).toEqual([[ctx, 0, false], [ctx, 2, false], [ctx, 2, true]]);
  expect(createElement).toHaveBeenCalledTimes(1);
  cache.release();
  expect(first.width).toBe(0);
  expect(cache.get(2, true)).not.toBe(first);
  expect(paint).toHaveBeenCalledTimes(4);
});

it('orders actors by depth, preserves ties and clears the previous room', () => {
  const layers = new DepthLayers<string>();
  const result: string[] = [];
  layers.add(5, 'plant');
  layers.add(3, 'Ren');
  layers.add(3, 'guest');
  layers.add(1, 'cook');
  layers.paint(item => result.push(item));
  expect(result).toEqual(['cook', 'Ren', 'guest', 'plant']);
  layers.add(4, 'courier');
  layers.paint(item => result.push(item));
  expect(result.slice(4)).toEqual(['courier']);
});

it('discards queued layers even if painting a frame fails', () => {
  const layers = new DepthLayers<number>();
  layers.add(1, 1);
  expect(() => layers.paint(() => { throw Error('lost context'); })).toThrow('lost context');
  const paint = vi.fn();
  layers.paint(paint);
  expect(paint).not.toHaveBeenCalled();
});
