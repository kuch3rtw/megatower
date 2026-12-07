import { beforeEach, expect, test, vi } from 'vitest';
import { gameOnFloor, initial, roomEdgeKey, sameCell } from '../../../../src/entities/tower';
import { useGame } from '../../../../src/pages/tower/model/store';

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
  const { run, select, planPlacement, confirmPlacement, completeVisit } = useGame.getState();
  run(true);
  const { shift, reservedEntrance, game } = useGame.getState();
  expect(shift).not.toBeNull();
  const lot = [{ x: 2, y: 3 }, { x: 3, y: 2 }].find(cell => !sameCell(cell, reservedEntrance!))!;
  select(0);
  planPlacement(lot);
  expect(confirmPlacement()).toBeNull();
  expect(completeVisit(game.shops[0])).toBe(9);
  expect(useGame.getState().game.traffic).toBe(13);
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

test('a wall edit during a shift is saved on the viewed upper floor', () => {
  writeSave.mockResolvedValue(1);
  const ground = initial();
  const ramen = ground.shops[0];
  const arcade = { x: 3, y: 2, kind: 1, level: 1 };
  const rooms = { land: [ramen, arcade], shops: [ramen, arcade], corridors: [{ x: 2, y: 3 }, { x: 3, y: 3 }] };
  const edge = roomEdgeKey(ramen, arcade);
  useGame.setState({ game: { ...ground, ...rooms, upperFloors: [rooms] }, running: true });

  expect(useGame.getState().confirmWallEdit(edge, 'door')).toBeNull();
  expect(writeSave).not.toHaveBeenCalled();

  useGame.getState().selectFloor(1);
  expect(useGame.getState().confirmWallEdit(edge, 'door')).not.toBeNull();
  const { game } = useGame.getState();
  expect(game.roomWalls).toBeUndefined();
  expect(gameOnFloor(game, 1).roomWalls).toEqual({ [edge]: 'door' });
  expect(writeSave).toHaveBeenCalledOnce();
  expect(writeSave).toHaveBeenCalledWith({ id: 1, game });
});

test('confirming a furniture purchase charges the session and persists the resulting layout', () => {
  writeSave.mockResolvedValue(1);
  const { game, confirmFurnitureEdit } = useGame.getState();
  const room = game.shops[0];
  const placement = { column: 4, row: 4, rotated: false };

  expect(confirmFurnitureEdit({
    source: room, room, placement, id: 'planter', name: 'planter', purchase: true
  })).toBe(true);
  const updated = useGame.getState().game;
  expect(updated.cash).toBe(game.cash - 25);
  expect(Object.values(updated.shops[0].transferredFurniture ?? {})).toMatchObject([
    { name: 'planter', placement }
  ]);
  expect(writeSave).toHaveBeenCalledOnce();
  expect(writeSave).toHaveBeenCalledWith({ id: 1, game: updated });
});

test('traffic is awarded once per activity per day using the latest session state', () => {
  writeSave.mockResolvedValue(1);
  const { completeActivity, advanceDay } = useGame.getState();
  completeActivity('Тренировка');
  completeActivity('Тренировка');
  completeActivity('Прогулка');

  expect(useGame.getState().game).toMatchObject({ day: 3, traffic: 44, done: ['Тренировка', 'Прогулка'] });
  expect(writeSave).toHaveBeenCalledTimes(2);

  advanceDay();
  completeActivity('Тренировка');
  expect(useGame.getState().game).toMatchObject({ day: 4, traffic: 64, done: ['Тренировка'] });
  expect(writeSave).toHaveBeenCalledTimes(4);
});

test('generator development prepares placement or saves a paid upgrade according to the current generator', () => {
  writeSave.mockResolvedValue(1);
  useGame.setState({ game: { ...initial(), cash: 200 } });
  const { developGenerator, planPlacement, confirmPlacement } = useGame.getState();
  const cell = { x: 2, y: 3 };

  expect(developGenerator()).toEqual({ type: 'placement' });
  expect(useGame.getState().order).toMatchObject({ type: 'generator' });
  expect(writeSave).not.toHaveBeenCalled();

  planPlacement(cell);
  expect(confirmPlacement()).not.toBeNull();
  expect(developGenerator()).toEqual({ type: 'upgraded', cell: { ...cell, level: 2 } });
  expect(useGame.getState().game).toMatchObject({ generator: { ...cell, level: 2 }, cash: 40 });
  expect(developGenerator()).toBeNull();
  expect(writeSave).toHaveBeenCalledTimes(2);
});

test('resizing the viewed floor clears pending construction only after a valid resize', () => {
  writeSave.mockResolvedValue(1);
  const { game } = useGame.getState();
  const floor = { land: [{ x: 3, y: 3 }], corridors: [], shops: [] };
  useGame.setState({ game: { ...game, upperFloors: [floor] }, floor: 1 });
  const { select, resizeViewedFloor } = useGame.getState();
  select(0);

  expect(resizeViewedFloor({ width: 2, height: 2 })).toBe(false);
  expect(useGame.getState().order).toMatchObject({ type: 'build', kind: 0 });
  expect(writeSave).not.toHaveBeenCalled();

  expect(resizeViewedFloor({ width: 7, height: 6 })).toBe(true);
  const updated = useGame.getState();
  expect(updated.order).toBeNull();
  expect(updated.game.grid).toBe(game.grid);
  expect(gameOnFloor(updated.game, 1).grid).toEqual({ width: 7, height: 6 });
  expect(writeSave).toHaveBeenCalledWith({ id: 1, game: updated.game });
});

test('venue commands persist the style, upgrade and furniture sale on the current room', () => {
  writeSave.mockResolvedValue(1);
  const game = initial();
  useGame.setState({ game });
  const room = game.shops[0];
  const { changeVenueStyle, upgradeVenue, confirmFurnitureEdit, sellFurniture } = useGame.getState();
  changeVenueStyle(room, { lighting: 'cool' });
  expect(upgradeVenue(room)).toMatchObject([{ level: 2, style: { lighting: 'cool' } }]);
  expect(confirmFurnitureEdit({
    source: room, room, placement: { column: 4, row: 4, rotated: false },
    id: 'planter', name: 'planter', purchase: true
  })).toBe(true);
  const [id] = Object.keys(useGame.getState().game.shops[0].transferredFurniture ?? {});
  expect(sellFurniture(room, id)).toBe(true);
  expect(sellFurniture(room, id)).toBe(false);

  const updated = useGame.getState().game;
  expect(updated).toMatchObject({ cash: 237, shops: [{ level: 2, style: { lighting: 'cool' }, transferredFurniture: {} }] });
  expect(writeSave).toHaveBeenCalledTimes(4);
  expect(writeSave).toHaveBeenLastCalledWith({ id: 1, game: updated });
});
