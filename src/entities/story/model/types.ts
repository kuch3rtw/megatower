export type Character = { name: string; initials: string; portrait?: string };
export type DialogueLine = { character: string; text: string };
export type StoryCondition<Fact extends string = string> = readonly Fact[];
export type Objective<Fact extends string = string> = {
  title: string;
  description: string;
  goal: Fact;
};

export type StoryEffect<Unlock extends string = string> =
  | { type: 'unlock'; id: Unlock }
  | { type: 'objective'; id: string }
  | { type: 'complete-objective' };

export type Scene<Fact extends string = string, Unlock extends string = string> = {
  id: string;
  when: StoryCondition<Fact>;
  skipWhen?: StoryCondition<Fact>;
  lines: readonly DialogueLine[];
  effects: readonly StoryEffect<Unlock>[];
};

export type Chapter<Fact extends string = string, Unlock extends string = string> = {
  id: string;
  title: string;
  characters: Readonly<Record<string, Character>>;
  objectives: Readonly<Record<string, Objective<Fact>>>;
  scenes: readonly Scene<Fact, Unlock>[];
};

export type DialogueCursor = { scene: string; line: number };

export type StoryProgress<Unlock extends string = string> = {
  version: 1;
  chapter: string;
  completed: readonly string[];
  active?: DialogueCursor;
  unlocks: readonly Unlock[];
  objective?: { id: string; completed: boolean };
};
