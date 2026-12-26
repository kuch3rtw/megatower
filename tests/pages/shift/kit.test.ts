import { afterEach, expect, it, vi } from 'vitest';
import { Game, mods, pt } from '../../../src/entities/shift';
import { readKit, saveKit, togglePart, installed } from '../../../src/pages/shift/kit';
import { Motion } from '../../../src/pages/shift/motion';

afterEach(() => vi.unstubAllGlobals());

it('shares the saved kit with the mission without persisting spent charges', () => {
  let data: string | null = null;
  vi.stubGlobal('localStorage', {
    getItem: () => data,
    setItem: (_: string, contents: string) => {
      data = contents;
    },
  });
  const kit = readKit();
  for (const id of [...mods, 'armor'] as const) togglePart(kit, id);
  expect(saveKit(kit)).toBe(true);
  const loaded = readKit();
  const g = new Game(loaded.loadout, loaded.armored, { staffed: false });
  const motion = new Motion(false);
  motion.update(g);
  const bone = (id: number) => motion.bones.slice(id * 16, id * 16 + 16);
  [10, 4, 7, 2, 1, 1].forEach((source, i) => expect(bone(20 + i)).toEqual(bone(source)));
  g.started = true;
  g.player.quiet = true;
  g.advanceFrame(2);
  g.player.pos = pt(6, 5);
  g.patrolGuard.suspicion = 0.999;
  g.advanceFrame(1 / 60);
  expect(g.equipment.chanceReady).toBe(false);
  g.patrolGuard.pos = pt(6, 4);
  g.patrolGuard.heading = 0;
  g.patrol.assign('investigate', g.player.pos, 4);
  g.advanceFrame(2.4);
  expect(g.equipment.armor).toBe(false);
  motion.update(g);
  expect(bone(24)[15]).toBe(0);
  expect(bone(25)[15]).toBe(0);
  expect(readKit()).toEqual(kit);
  togglePart(kit, 'magnet');
  expect(installed(kit, 'magnet')).toBe(false);
  expect(kit.loadout).toEqual(mods.filter((m) => m !== 'magnet'));
});

it('ignores malformed and obsolete kit entries', () => {
  vi.stubGlobal('localStorage', {
    getItem: () => JSON.stringify({ loadout: ['bad', 'optic', 'optic'], armored: 1 }),
  });
  expect(readKit()).toEqual({ loadout: ['optic'], armored: false });
  vi.stubGlobal('localStorage', { getItem: () => '{broken' });
  expect(readKit()).toEqual({ loadout: [], armored: false });
});
