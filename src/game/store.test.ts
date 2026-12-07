import { beforeEach, expect, test, vi } from 'vitest';
import { earn, initial, sameCell } from './engine';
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
    floor: 0,
    shift: null,
    reservedEntrance: undefined,
    sandbox: false,
    resetting: false,
    order: null,
    error: ''
  });
});

test('revenue unlocks construction during a shift, keeping the entrance and updating the visitor plan', () => {
  writeSave.mockResolvedValue(1);
  useGame.setState(({ game }) => ({ game: { ...game, cash: 115 } }));
  const { run, select, planPlacement, confirmPlacement, set } = useGame.getState();
  run(true);
  const { shift, reservedEntrance, game } = useGame.getState();
  expect(shift).not.toBeNull();
  const lot = [{ x: 2, y: 3 }, { x: 3, y: 2 }].find(cell => !sameCell(cell, reservedEntrance!))!;
  select(0);
  planPlacement(lot);
  expect(confirmPlacement()).toBeNull();
  set(earn(game, game.shops[0]));
  planPlacement(reservedEntrance!);
  expect(confirmPlacement()).toBeNull();
  planPlacement(lot);
  expect(confirmPlacement()).not.toBeNull();
  expect(useGame.getState()).toMatchObject({ running: true, shift: { entry: shift!.entry }, reservedEntrance });
  expect(useGame.getState().shift?.reachableRooms.size).toBeGreaterThan(shift!.reachableRooms.size);
  expect(useGame.getState().shift?.visits).toHaveLength(shift!.visits.length);
  expect(useGame.getState().game.cash).toBe(4);
  expect(useGame.getState().game.shops).toHaveLength(2);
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

test('generator placement can be revised and cancelled before a single payment', () => {
  writeSave.mockResolvedValue(1);
  const game = initial();
  useGame.setState({ game });
  const { selectDevelopment, planPlacement, cancelPlacement, confirmPlacement } = useGame.getState();
  selectDevelopment('generator');
  planPlacement({ x: 2, y: 3 });
  cancelPlacement();
  expect(useGame.getState().game).toBe(game);
  expect(writeSave).not.toHaveBeenCalled();
  selectDevelopment('generator');
  planPlacement({ x: 2, y: 3 });
  planPlacement({ x: 3, y: 3 });
  expect(confirmPlacement()).toMatchObject({ x: 3, y: 3 });
  expect(confirmPlacement()).toBeNull();
  expect(useGame.getState().game).toMatchObject({ cash: 270, generator: { x: 3, y: 3, level: 1 } });
  expect(writeSave).toHaveBeenCalledTimes(1);
});
