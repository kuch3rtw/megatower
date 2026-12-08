import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { gameOnFloor, initial, roomEdgeKey, sameCell } from '../../../../src/entities/tower';
import { getStoryDialogue, getStoryObjective } from '../../../../src/features/story';
import { parseCalendarDate, realClock } from '../../../../src/shared/lib/calendar-clock';
import { selectedPlacement } from '../../../../src/pages/tower/model/placement';
import { load, useGame } from '../../../../src/pages/tower/model/store';

const { readSave, writeSave } = vi.hoisted(() => ({ readSave: vi.fn(), writeSave: vi.fn() }));
vi.mock('dexie', () => ({
  default: class TestDatabase {
    saves = { get: readSave, put: writeSave };

    version() {
      return { stores: () => { this.saves = { get: readSave, put: writeSave }; } };
    }
  }
}));

beforeEach(() => {
  readSave.mockReset();
  writeSave.mockReset();
  useGame.setState({
    game: { ...initial(), cash: 70, traffic: 14, day: 3, calendarDay: realClock.today() },
    developer: false,
    simulationSpeed: 1,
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

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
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

test('selected placement rejects a reserved entry and refreshes when the entry clears', () => {
  writeSave.mockResolvedValue(1);
  const destination = { x: 3, y: 2 };
  useGame.setState(({ game }) => ({
    game: { ...game, cash: 500 },
    order: { type: 'build', kind: 0, destination },
    reservedEntrance: destination
  }));
  const blocked = useGame.getState();
  expect(selectedPlacement(blocked)).toMatchObject({ valid: false, reason: 'unavailable' });
  expect(blocked.confirmPlacement()).toBeNull();

  useGame.setState({ reservedEntrance: undefined });
  const available = useGame.getState();
  const result = selectedPlacement(available);
  expect(result).toMatchObject({ valid: true, next: { cash: 380 } });
  expect(selectedPlacement(available)).toBe(result);
  expect(available.confirmPlacement()).toMatchObject(destination);
  expect(writeSave).toHaveBeenCalledOnce();
});

test('the placement preview preserves the projected move when the ground-floor access check rejects it', () => {
  const from = { x: 3, y: 2 };
  const destination = { x: 5, y: 5 };
  useGame.setState(({ game }) => ({
    game: {
      ...game,
      shops: [...game.shops, { ...from, kind: 1, level: 1 }],
      land: [{ x: 2, y: 2 }, from, destination]
    },
    order: { type: 'move', from, destination }
  }));
  const state = useGame.getState();
  expect(selectedPlacement(state)).toMatchObject({
    valid: false, reason: 'disconnected', next: { shops: [state.game.shops[0], { ...destination, kind: 1 }] }
  });
  expect(state.confirmPlacement()).toBeNull();
  expect(writeSave).not.toHaveBeenCalled();
});

test('a selected generator can be previewed only on the ground floor', () => {
  const destination = { x: 3, y: 3 };
  useGame.setState(({ game }) => ({
    game: { ...game, cash: 500, upperFloors: [{ land: [destination], shops: [], corridors: [] }] },
    floor: 1,
    order: { type: 'generator', destination }
  }));
  const state = useGame.getState();
  expect(selectedPlacement(state)).toMatchObject({ valid: false, reason: 'blocked' });
  expect(state.confirmPlacement()).toBeNull();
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
  const { game } = useGame.getState();
  expect(writeSave).toHaveBeenCalledWith({ id: 1, game });
  expect(useGame.getState()).toMatchObject({
    game: { shops: [], story: { active: { scene: 'CH01-01', line: 0 } } }, order: null, resetting: false
  });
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
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 7, 23, 59));
  useGame.setState(({ game }) => ({ game: { ...game, calendarDay: realClock.today() } }));
  const { completeActivity, syncDay } = useGame.getState();
  completeActivity('Тренировка');
  completeActivity('Тренировка');
  completeActivity('Прогулка');

  expect(useGame.getState().game).toMatchObject({ day: 3, traffic: 44, done: ['Тренировка', 'Прогулка'] });
  expect(writeSave).toHaveBeenCalledTimes(2);

  vi.setSystemTime(new Date(2026, 11, 8, 0, 1));
  syncDay();
  syncDay();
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

function finishDialogue() {
  const { game, advanceDialogue } = useGame.getState();
  const dialogue = getStoryDialogue(game)!;
  for (let line = dialogue.cursor.line; line < dialogue.total; line++) {
    advanceDialogue({ ...dialogue.cursor, line });
  }
}

test('a fresh save plays the introduction and resumes its exact line after reload', async () => {
  writeSave.mockResolvedValue(1);
  await load();
  const { game, advanceDialogue, select } = useGame.getState();
  const opening = getStoryDialogue(game)!;
  expect(game.shops).toEqual([]);
  expect(opening.cursor).toEqual({ scene: 'CH01-01', line: 0 });
  select(0);
  expect(useGame.getState().order).toBeNull();

  advanceDialogue(opening.cursor);
  advanceDialogue(opening.cursor);
  const midDialogue = writeSave.mock.lastCall?.[0];
  expect(midDialogue.game.story.active).toEqual({ scene: 'CH01-01', line: 1 });
  readSave.mockResolvedValue(structuredClone(midDialogue));
  await load();
  expect(getStoryDialogue(useGame.getState().game)?.cursor).toEqual({ scene: 'CH01-01', line: 1 });

  finishDialogue();
  const afterIntro = writeSave.mock.lastCall?.[0];
  const writes = writeSave.mock.calls.length;
  advanceDialogue({ scene: 'CH01-01', line: opening.total - 1 });
  expect(writeSave).toHaveBeenCalledTimes(writes);
  readSave.mockResolvedValue(structuredClone(afterIntro));
  await load();
  expect(getStoryDialogue(useGame.getState().game)).toBeUndefined();
  expect(useGame.getState().game.story).toMatchObject({
    completed: ['CH01-01'], unlocks: ['build-ramen'], objective: { id: 'build-ramen', completed: false }
  });
});

test('the opening scenes lead from the first customer to the capacity objective', async () => {
  writeSave.mockResolvedValue(1);
  await load();
  const commands = useGame.getState();
  finishDialogue();
  commands.select(1);
  expect(useGame.getState().order).toBeNull();
  const cell = { x: 2, y: 2 };
  commands.select(0);
  expect(useGame.getState().order).toMatchObject({ type: 'build', destination: cell });
  expect(useGame.getState().game.cash).toBe(350);
  commands.planPlacement({ x: 3, y: 3 });
  expect(commands.confirmPlacement()).toMatchObject(cell);
  expect(commands.confirmPlacement()).toBeNull();
  expect(useGame.getState().game.cash).toBe(230);
  const edit = {
    source: cell, room: cell, id: 'booth', name: 'booth' as const, purchase: true,
    placement: { column: 3, row: 1, rotated: true }
  };
  expect(getStoryDialogue(useGame.getState().game)?.cursor.scene).toBe('CH01-02');
  expect(commands.confirmFurnitureEdit(edit)).toBe(false);
  finishDialogue();
  commands.run(true);
  expect(useGame.getState().running).toBe(false);
  expect(commands.confirmFurnitureEdit(edit)).toBe(true);
  expect(getStoryDialogue(useGame.getState().game)?.cursor.scene).toBe('CH01-03');
  expect(commands.completeVisit(useGame.getState().game.shops[0], 'booth')).toBeNull();
  finishDialogue();

  commands.run(true);
  const { shift, game } = useGame.getState();
  expect(shift?.singleVisit).toEqual({ servedAtStart: 0 });
  expect(shift?.visits.every(visit => visit.slot.pose === 'seated')).toBe(true);
  const { shop, slot } = shift!.visits[0];
  expect(commands.completeVisit(shop, slot.equipment)).toBe(10);
  expect(commands.completeVisit(shop, slot.equipment)).toBeNull();
  const paid = useGame.getState().game;
  expect(paid).toMatchObject({ traffic: 0, cash: game.cash + 10, served: 1, servedByBusiness: { [shop.businessId!]: 1 } });
  expect(getStoryDialogue(paid)?.cursor.scene).toBe('CH01-04');
  finishDialogue();
  commands.run(false);
  expect(getStoryObjective(useGame.getState().game)).toMatchObject({ goal: 'ramen-visited', current: 1, target: 3 });
  const oldGame = useGame.getState().game;
  readSave.mockResolvedValue({
    id: 1, game: { ...oldGame, story: { ...oldGame.story, objective: { id: 'first-customer', completed: true } } }
  });
  await load();
  expect(getStoryObjective(useGame.getState().game)).toMatchObject({ goal: 'ramen-visited', current: 1, target: 3 });
  expect(getStoryDialogue(useGame.getState().game)).toBeUndefined();

  for (const servedAtStart of [1, 2]) {
    commands.run(true);
    expect(useGame.getState().shift?.singleVisit).toEqual({ servedAtStart });
    expect(commands.completeVisit(shop, slot.equipment)).toBe(10);
    expect(commands.completeVisit(shop, slot.equipment)).toBeNull();
    commands.run(false);
  }
  expect(getStoryDialogue(useGame.getState().game)?.cursor.scene).toBe('CH01-05');
  finishDialogue();
  expect(getStoryObjective(useGame.getState().game)).toMatchObject({ goal: 'ramen-capacity', current: 1, target: 2 });
  commands.select(0);
  commands.planPlacement({ x: 2, y: 3 });
  expect(commands.confirmPlacement()).toMatchObject({ x: 2, y: 3 });
  const expandedGame = useGame.getState().game;
  expect(expandedGame.shops[1].businessId).toBe(shop.businessId);
  expect(expandedGame.cash).toBe(50);
  readSave.mockResolvedValue({ id: 1, game: expandedGame });
  await load();

  const expansion = { x: 2, y: 3 };
  expect(commands.confirmFurnitureEdit({ ...edit, source: expansion, room: expansion })).toBe(true);
  const equipped = useGame.getState().game;
  const [booth] = Object.values(equipped.shops[1].transferredFurniture ?? {});
  expect(booth.paid).toBe(0);
  expect(equipped).toMatchObject({ cash: 50, expansionBoothClaimed: true });
  expect(getStoryObjective(equipped)).toMatchObject({ goal: 'ramen-capacity', completed: true });

  commands.completeActivity('Готовка');
  commands.run(true);
  expect(useGame.getState().running).toBe(true);
  expect(useGame.getState().shift?.singleVisit).toBeUndefined();
  expect(commands.completeVisit(shop, slot.equipment)).toBe(10);
  expect(getStoryDialogue(useGame.getState().game)).toBeUndefined();
});

test('a legacy save remains playable without starting the story', async () => {
  readSave.mockResolvedValue({ id: 1, game: { ...initial(), cash: 444, served: 9 } });
  await load();
  const { game } = useGame.getState();
  expect(game).toMatchObject({ cash: 444, served: 9, shops: [{ kind: 0 }] });
  expect(game.story).toBeUndefined();
  expect(writeSave).toHaveBeenCalledWith({ id: 1, game: { ...game, calendarDay: realClock.today() } });
});


test.each([true, false])('developer progression keeps the campaign separate with Vite DEV=%s', async dev => {
  vi.stubEnv('DEV', dev);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 7, 12));
  const baseline = { ...useGame.getState().game, calendarDay: realClock.today() };
  const saves = new Map<number, { id: number; game: typeof baseline }>([[1, { id: 1, game: baseline }]]);
  const session = new Map<string, string>();
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => session.get(key),
    setItem: (key: string, value: string) => session.set(key, value),
    removeItem: (key: string) => session.delete(key)
  });
  readSave.mockImplementation(async (id: number) => structuredClone(saves.get(id)));
  writeSave.mockImplementation(async (record: { id: number; game: typeof baseline }) => {
    saves.set(record.id, structuredClone(record));
    return record.id;
  });

  const commands = useGame.getState();
  await expect(commands.setDeveloper(true)).resolves.toBe(true);
  const started = useGame.getState().game;
  const day = parseCalendarDate('2026-12-07');
  expect(started.calendarDay).toBe(day);
  commands.completeActivity('Тренировка');
  commands.completeActivity('Тренировка');
  expect(useGame.getState().game).toMatchObject({ traffic: 20, done: ['Тренировка'] });

  commands.advanceCalendar(day + 1);
  commands.completeAllActivities();
  commands.completeAllActivities();
  expect(useGame.getState().game).toMatchObject({ day: 2, traffic: 84 });
  expect(useGame.getState().game.done).toHaveLength(7);

  commands.advanceCalendar(day + 2);
  commands.completeAllActivities();
  commands.advanceCalendar(day + 9);
  commands.advanceCalendar(day + 30);
  commands.advanceCalendar(day + 30);
  commands.advanceCalendar(day);
  commands.advanceCalendar(parseCalendarDate('2027-02-29'));
  expect(useGame.getState().game).toMatchObject({
    day: 31, calendarDay: day + 30, done: [], traffic: 148, cash: started.cash, served: started.served
  });

  commands.setSimulationSpeed(60);
  expect(useGame.getState().simulationSpeed).toBe(60);
  vi.setSystemTime(new Date(2026, 11, 7, 21));
  commands.syncDay();
  expect(useGame.getState().game.calendarDay).toBe(day + 30);

  useGame.setState({ ready: false, developer: false, game: initial() });
  await load();
  expect(useGame.getState()).toMatchObject({ developer: true, simulationSpeed: 1, game: { calendarDay: day + 30 } });
  await expect(commands.reset()).resolves.toBe(true);
  expect(useGame.getState().game).toMatchObject({ day: 1, calendarDay: day, traffic: 0 });
  expect(writeSave.mock.calls.every(([record]) => record.id === 2)).toBe(true);
  expect(saves.get(1)?.game).toEqual(baseline);

  await expect(commands.setDeveloper(false)).resolves.toBe(true);
  expect(useGame.getState()).toMatchObject({ developer: false, game: baseline });
  expect(session.size).toBe(0);
});

test('the first activity after several real days opens the current day before awarding traffic', () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 0, 4, 12));
  const day = realClock.today();
  useGame.setState(({ game }) => ({ game: { ...game, calendarDay: day - 7, done: ['Готовка'] } }));
  writeSave.mockResolvedValue(1);

  useGame.getState().completeActivity('Готовка');
  expect(useGame.getState().game).toMatchObject({ calendarDay: day, day: 10, traffic: 19, done: ['Готовка'] });
  vi.setSystemTime(new Date(2027, 0, 3, 12));
  useGame.getState().completeActivity('Готовка');
  useGame.getState().syncDay();
  expect(writeSave).toHaveBeenCalledOnce();
});
