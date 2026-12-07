import { expect, test } from 'vitest';
import { advanceStory, evaluateStory, startStory, type Chapter } from '../../../src/entities/story';

const chapter: Chapter<'built' | 'equipped', 'open'> = {
  id: 'chapter',
  title: 'Test',
  characters: { friend: { name: 'Friend', initials: 'F' } },
  objectives: {},
  scenes: [
    { id: 'intro', when: [], lines: [{ character: 'friend', text: 'Start' }], effects: [] },
    { id: 'opening', when: ['built', 'equipped'], lines: [{ character: 'friend', text: 'Open' }],
      effects: [{ type: 'unlock', id: 'open' }] }
  ]
};

test('pre-fulfilled conditions are recognised in order without overlaying or replaying scenes', () => {
  const opening = evaluateStory(chapter, startStory<'open'>(chapter), () => true);
  expect(opening.active?.scene).toBe('intro');
  expect(evaluateStory(chapter, opening, () => true)).toBe(opening);

  const first = advanceStory(chapter, opening, opening.active!);
  expect(evaluateStory(chapter, first, fact => fact === 'built')).toBe(first);
  const second = evaluateStory(chapter, first, () => true);
  expect(second.active?.scene).toBe('opening');

  const finished = advanceStory(chapter, second, second.active!);
  expect(finished.unlocks).toEqual(['open']);
  expect(advanceStory(chapter, finished, second.active!)).toBe(finished);
  expect(evaluateStory(chapter, finished, () => true)).toBe(finished);
});

test('a scene skipped for pre-fulfilled conditions still applies its effects once', () => {
  const opening = { ...chapter.scenes[1], skipWhen: ['equipped'] as const };
  const branch = { ...chapter, scenes: [opening] };
  const progress = evaluateStory(branch, startStory<'open'>(branch), () => true);
  expect(progress).toMatchObject({ completed: ['opening'], unlocks: ['open'] });
  expect(progress.active).toBeUndefined();
  expect(evaluateStory(branch, progress, () => true)).toBe(progress);
});
