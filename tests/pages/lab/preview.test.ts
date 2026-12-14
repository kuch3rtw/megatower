import { expect, test } from 'vitest';
import { initial, stages } from '../../../src/pages/lab/layout';
import { animations, makePreview, type Animation } from '../../../src/pages/lab/preview';

const room = stages[0];
const clips = (Object.keys(animations) as Animation[]).filter(id => id !== 'shift');

test.each(clips)('%s loops independently and can be scrubbed in both directions', id => {
  const preview = makePreview(initial,room,id)!;
  const snapshot = () => preview.chef?.frame ?? preview.visit.frame ?? preview.visit.state;
  const first = snapshot();
  expect(first).toBeDefined();
  preview.tick(preview.duration);
  expect(snapshot()).toEqual(first);
  preview.seek(.5);
  const mid = snapshot();
  expect(mid).not.toEqual(first);
  preview.seek(1);
  expect(snapshot()).toBeDefined();
  preview.seek(.5);
  expect(snapshot()).toEqual(mid);
  preview.seek(0);
  expect(snapshot()).toEqual(first);
});

test('preview jumps to the work cell and never crosses into another action', () => {
  for (const [id,pose] of [['prep','prep6'],['plate','prep15'],['bar','serve61'],['stove','stove15'],['noodles','noodles7'],['setdown','noodles23']] as const) {
    const preview = makePreview(initial,room,id)!;
    preview.seek(1);
    expect(preview.chef?.frame.pose).toBe(pose);
    expect(preview.visit.active).toBe(false);
    expect(preview.visit.seated).toBeUndefined();
    expect(preview.chef?.servings).toBe(0);
  }
});

test('a missing station or inaccessible chair disables only the affected clips', () => {
  const items = initial.filter(item => item.kind !== 'sink' && item.kind !== 'chair');
  expect(makePreview(items,room,'sink')).toBeUndefined();
  expect(makePreview(items,room,'eat')).toBeUndefined();
  expect(makePreview(items,room,'stove')).toBeDefined();
});
