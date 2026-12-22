import { afterEach, expect, it, vi } from 'vitest';
import { stages } from '../../../src/pages/lab/layout';
import { readFloor, storeFloor } from '../../../src/pages/lab/session';

afterEach(() => vi.unstubAllGlobals());

it('keeps expanded layouts between locations and rejects damaged saves', () => {
  let data: string | null = null;
  vi.stubGlobal('sessionStorage', {
    getItem: () => data,
    setItem: (_: string, value: string) => {
      data = value;
    },
  });
  for (const [level] of stages.entries()) {
    const items = stages.slice(0, level + 1).flatMap((s) => s.additions);
    storeFloor(level, items);
    expect(readFloor()).toEqual({ level, items });
    items[0] = { ...items[0], x: 20 };
    storeFloor(level, items);
    expect(readFloor()).toBeUndefined();
  }
});
