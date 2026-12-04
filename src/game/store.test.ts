import { beforeEach, expect, test, vi } from 'vitest';
import { initial } from './engine';
import { useGame } from './store';

const { writeSave } = vi.hoisted(() => ({ writeSave: vi.fn() }));
vi.mock('dexie', () => ({
  default: class TestDatabase {
    saves = { put: writeSave };

    version() {
      return { stores: () => { this.saves = { put: writeSave }; } };
    }
  }
}));

beforeEach(() => {
  writeSave.mockReset();
  useGame.setState({
    game: { ...initial(), cash: 70, traffic: 14, day: 3 },
    ready: true,
    running: false,
    sandbox: false,
    resetting: false,
    order: null,
    error: ''
  });
});

test('sandbox grants construction space and keeps its edits out of the campaign save', async () => {
  const campaign = useGame.getState().game;
  useGame.getState().setSandbox(true);
  const test = useGame.getState();
  expect(test.game.land).toHaveLength(25);
  expect(test.game.cash).toBe(10000);
  test.selectDevelopment('corridor');
  test.planPlacement({ x: 4, y: 4 });
  expect(test.confirmPlacement()).not.toBeNull();
  expect(useGame.getState().game.corridors).toHaveLength(4);
  await expect(test.reset()).resolves.toBe(true);
  expect(writeSave).not.toHaveBeenCalled();
  test.setSandbox(false);
  expect(useGame.getState()).toMatchObject({ game: campaign, sandbox: false });
});

test('reset writes the starting save and clears a pending move', async () => {
  const { startMove, planPlacement, reset } = useGame.getState();
  startMove({ x: 2, y: 2 });
  planPlacement({ x: 3, y: 2 });
  writeSave.mockResolvedValue(1);

  await expect(reset()).resolves.toBe(true);
  expect(writeSave).toHaveBeenCalledOnce();
  expect(writeSave).toHaveBeenCalledWith({ id: 1, game: initial() });
  expect(useGame.getState()).toMatchObject({ game: initial(), order: null, resetting: false });
});

test('a failed reset keeps the current game and reports the save failure', async () => {
  const { game, reset } = useGame.getState();
  writeSave.mockRejectedValue(new Error('IndexedDB write failed'));

  await expect(reset()).resolves.toBe(false);
  expect(useGame.getState()).toMatchObject({
    game,
    error: 'Не удалось сбросить сохранение. Попробуй ещё раз.',
    resetting: false
  });
});
