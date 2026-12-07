import type { Chapter, DialogueCursor, Scene, StoryProgress } from './types';

export function startStory<Unlock extends string>(chapter: { id: string }): StoryProgress<Unlock> {
  return { version: 1, chapter: chapter.id, completed: [], unlocks: [] };
}

export function evaluateStory<Fact extends string, Unlock extends string>(
  chapter: Chapter<Fact, Unlock>, progress: StoryProgress<Unlock>, isTrue: (fact: Fact) => boolean
): StoryProgress<Unlock> {
  if (progress.chapter !== chapter.id || progress.active) return progress;
  for (const scene of chapter.scenes) {
    if (progress.completed.includes(scene.id)) continue;
    if (!scene.when.every(isTrue)) break;
    if (!scene.skipWhen?.every(isTrue)) return { ...progress, active: { scene: scene.id, line: 0 } };
    progress = finishScene(progress, scene);
  }
  return progress;
}

export function advanceStory<Fact extends string, Unlock extends string>(
  chapter: Chapter<Fact, Unlock>, progress: StoryProgress<Unlock>, expected: DialogueCursor
): StoryProgress<Unlock> {
  const { active } = progress;
  if (progress.chapter !== chapter.id || active?.scene !== expected.scene || active.line !== expected.line) {
    return progress;
  }
  const scene = chapter.scenes.find(item => item.id === active.scene);
  if (!scene || progress.completed.includes(scene.id)) return progress;
  if (active.line + 1 < scene.lines.length) {
    return { ...progress, active: { ...active, line: active.line + 1 } };
  }

  return finishScene(progress, scene);
}

function finishScene<Fact extends string, Unlock extends string>(progress: StoryProgress<Unlock>, scene: Scene<Fact, Unlock>) {
  const unlocks = new Set(progress.unlocks);
  let objective = progress.objective;
  for (const effect of scene.effects) {
    switch (effect.type) {
      case 'unlock':
        unlocks.add(effect.id);
        break;
      case 'objective':
        objective = { id: effect.id, completed: false };
        break;
      case 'complete-objective':
        if (objective) objective = { ...objective, completed: true };
        break;
    }
  }
  return { ...progress, completed: [...progress.completed, scene.id], active: undefined, unlocks: [...unlocks], objective };
}
