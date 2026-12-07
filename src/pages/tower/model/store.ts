import { create } from 'zustand';
import {
  buildFloor, campaignVisitorPlan, earn, gameOnFloor, improveGenerator, initial, landFor, migrateBusinessZones, migrateFloorGrids,
  migrateRoomDoors, projectCounterPlacement, projectFurniturePlacement, projectFurnitureSale, projectWallEdit,
  resizeFloorGrid, roomEdges, sandboxGame, saveFloorLayout, servicePayment, shopAt, styleBusiness, upgradeBusiness, visitorPlan
} from '../../../entities/tower';
import {
  accessibleRamen, advanceTowerDialogue, canBuildStoryVenue, canBuyStoryFurniture, canSpendOnDevelopment,
  hasStoryUnlock, needsStoryCustomer, newStoryGame, projectStoryFurniturePurchase, reconcileStory, recordBusinessVisit
} from '../../../features/story';
import { debugClock, realClock } from '../../../shared/lib/calendar-clock';
import { readSave, writeSave, type SaveSlot } from '../api/save';
import { completeActivities, syncCalendar, type TowerGame } from './calendar';
import { trafficActivities } from './constants';
import {
  canPlace, keepsPlacementConnected, placementSpec, projectPlacement
} from './placement';
import type { GameStore, PlacementOrder, Shift, TrafficActivity } from './types';

const developerSessionKey = 'megatower.developer';

function developerSession(active?: boolean) {
  if (!import.meta.env.DEV) return false;
  try {
    if (active !== undefined) {
      if (active) sessionStorage.setItem(developerSessionKey, 'true');
      else sessionStorage.removeItem(developerSessionKey);
    }
    return sessionStorage.getItem(developerSessionKey) === 'true';
  } catch {
    return false;
  }
}

async function loadSlot(slot: SaveSlot, onSaveError?: () => void) {
  const saved = await readSave(slot);
  const game = saved ? reconcileStory(migrateBusinessZones(migrateFloorGrids(migrateRoomDoors(saved)))) : newStoryGame();
  const clock = slot === 'developer' && saved?.calendarDay !== undefined ? debugClock(saved.calendarDay) : realClock;
  const dated = syncCalendar(game, clock);
  if (!saved || dated !== game) {
    try {
      await writeSave(dated, slot);
    } catch (error) {
      if (!onSaveError) throw error;
      onSaveError();
    }
  }
  return dated;
}

export const useGame = create<GameStore>((set, get) => {
  let campaign: { game: TowerGame; error: string } | undefined;
  function save(game: TowerGame) {
    if (get().sandbox) {
      return;
    }
    const developer = get().developer;
    void writeSave(game, developer ? 'developer' : 'campaign').catch(() => {
      if (get().developer === developer && !get().sandbox) set({ error: 'Не удалось сохранить прогресс' });
    });
  }

  function commitGame(edited: TowerGame) {
    const game = reconcileStory(edited);
    set({ game });
    save(game);
  }

  function commitViewedFloor(saved: TowerGame, floor: number, edited: TowerGame) {
    commitGame(saveFloorLayout(saved, floor, edited));
  }

  function finishActivities(names: readonly TrafficActivity[]) {
    const { game, ready, resetting, developer } = get();
    if (!ready || resetting) return;
    const current = developer ? game : syncCalendar(game, realClock);
    const next = completeActivities(current, names);
    if (next !== game) commitGame(next);
  }

  return {
    game: initial(),
    developer: false,
    simulationSpeed: 1,
    floor: 0,
    order: null,
    running: false,
    shift: null,
    ready: false,
    resetting: false,
    sandbox: false,
    error: '',
    selectFloor: floor => {
      const state = get();
      if (state.ready && !state.resetting && Number.isInteger(floor)
        && floor >= 0 && floor <= (state.game.upperFloors?.length ?? 0)) {
        set({ floor, order: null });
      }
    },
    addFloor: () => {
      const { game, ready, resetting } = get();
      if (ready && !resetting && canSpendOnDevelopment(game)) {
        const next = buildFloor(game);
        if (next !== game && next.upperFloors) {
          set({ game: next, order: null, floor: next.upperFloors.length });
          save(next);
          return true;
        }
      }
      return false;
    },
    developGenerator: () => {
      const { game, floor, running, resetting, ready, selectDevelopment } = get();
      if (floor !== 0 || running || resetting || !ready || !canSpendOnDevelopment(game)) {
        return null;
      }
      if (!game.generator) {
        selectDevelopment('generator');
        return { type: 'placement' };
      }
      const next = improveGenerator(game);
      if (next === game || !next.generator) {
        return null;
      }
      commitGame(next);
      return { type: 'upgraded', cell: next.generator };
    },
    resizeViewedFloor: grid => {
      const { game: saved, floor, ready, resetting, running } = get();
      if (!ready || resetting || (running && floor === 0)) {
        return false;
      }
      const next = resizeFloorGrid(gameOnFloor(saved, floor), grid);
      if (!next) {
        return false;
      }
      const game = saveFloorLayout(saved, floor, next);
      set({ game, order: null });
      save(game);
      return true;
    },
    changeVenueStyle: (room, style) => {
      const { game: saved, floor, ready, resetting } = get();
      if (!ready || resetting) return;
      const game = gameOnFloor(saved, floor);
      const next = styleBusiness(game, room, style);
      if (next !== game) {
        commitViewedFloor(saved, floor, next);
      }
    },
    upgradeVenue: room => {
      const { game: saved, floor, ready, resetting } = get();
      if (!ready || resetting || !canSpendOnDevelopment(saved)) {
        return null;
      }
      const game = gameOnFloor(saved, floor);
      const next = upgradeBusiness(game, room);
      if (!next) {
        return null;
      }
      commitViewedFloor(saved, floor, next);
      return next.shops.filter((shop, index) => shop !== game.shops[index]);
    },
    sellFurniture: (room, id) => {
      const { game: saved, floor, ready, resetting, running } = get();
      if (!ready || resetting || (running && floor === 0)) {
        return false;
      }
      const next = projectFurnitureSale(gameOnFloor(saved, floor), room, id);
      if (!next) {
        return false;
      }
      commitViewedFloor(saved, floor, next);
      return true;
    },
    completeActivity: name => finishActivities([name]),
    completeAllActivities: () => {
      if (import.meta.env.DEV && get().developer) finishActivities(trafficActivities.map(({ name }) => name));
    },
    syncDay: () => {
      const { game, ready, resetting, developer } = get();
      if (!ready || resetting || developer) return;
      const next = syncCalendar(game, realClock);
      if (next !== game) commitGame(next);
    },
    advanceCalendar: target => {
      const { game, ready, resetting, developer } = get();
      if (!import.meta.env.DEV || !ready || resetting || !developer) return;
      const next = syncCalendar(game, debugClock(target));
      if (next !== game) commitGame(next);
    },
    setSimulationSpeed: speed => {
      if (import.meta.env.DEV && get().developer && [0, 1, 5, 10, 60].includes(speed)) {
        set({ simulationSpeed: speed });
      }
    },
    setDeveloper: async active => {
      const { ready, running, resetting, sandbox, developer } = get();
      if (!import.meta.env.DEV || !ready || resetting || sandbox || active === developer || (active && running)) return false;
      get().run(false);
      set({ resetting: true });
      try {
        const game = await loadSlot(active ? 'developer' : 'campaign');
        developerSession(active);
        set({ game, developer: active, simulationSpeed: 1, floor: 0, order: null, error: '' });
        return true;
      } catch {
        set({ error: 'Не удалось открыть сохранение' });
        return false;
      } finally {
        set({ resetting: false });
      }
    },
    select: kind => {
      const { game, floor, ready, resetting, order, reservedEntrance, shift } = get();
      if (!ready || resetting || game.story?.active || (game.story && floor !== 0) || !canBuildStoryVenue(game, kind)) return;
      if (order?.type === 'build' && order.kind === kind) {
        set({ order: null });
        return;
      }

      const next: PlacementOrder = { type: 'build', kind, destination: null };
      if (game.story && floor === 0 && !game.shops.length) {
        // The vacant lot has a fixed starter cell. Offer its preview before asking for confirmation.
        next.destination = landFor(game).find(cell =>
          canPlace(game, next, cell, reservedEntrance) && keepsPlacementConnected(game, next, cell, shift?.entry)
        ) ?? null;
      }
      set({ order: next });
    },
    selectDevelopment: type => {
      const { game, ready, resetting } = get();
      if (ready && !resetting && canSpendOnDevelopment(game) && (type !== 'generator' || get().floor === 0)) {
        set({ order: { type, destination: null } });
      }
    },
    setSandbox: active => {
      const { game, error, ready, running, resetting, sandbox } = get();
      if (!import.meta.env.DEV || !ready || running || resetting || get().developer || sandbox === active) {
        return;
      }
      if (active) {
        campaign = { game, error };
        set({ game: sandboxGame(), floor: 0, sandbox: true, order: null, error: '' });
      } else if (campaign) {
        set({ ...campaign, floor: 0, sandbox: false, order: null });
        campaign = undefined;
        get().syncDay();
      }
    },
    startMove: from => {
      const { game, floor, ready, running, resetting } = get();
      if (ready && (!running || floor > 0) && !resetting && shopAt(gameOnFloor(game, floor), from)) {
        set({ order: { type: 'move', from, destination: null } });
      }
    },
    planPlacement: cell => {
      const { game, floor, order, ready, resetting, reservedEntrance } = get();
      if (ready && !resetting && order && canPlace(gameOnFloor(game, floor), order, cell, floor === 0 ? reservedEntrance : undefined)) {
        set({ order: { ...order, destination: cell } });
      }
    },
    confirmPlacement: () => {
      const { game, floor, order, ready, resetting, reservedEntrance, shift } = get();
      if (shift?.singleVisit || game.story?.active || (order?.type === 'build' && ((game.story && floor !== 0) || !canBuildStoryVenue(game, order.kind)))
        || (order && order.type !== 'build' && order.type !== 'move' && !canSpendOnDevelopment(game))) return null;
      const viewed = gameOnFloor(game, floor);
      const destination = order?.destination;
      const spec = placementSpec(viewed, order);
      if (!ready || resetting || (order?.type === 'generator' && floor !== 0) || !order || !destination || !spec
        || !canPlace(viewed, order, destination, floor === 0 ? reservedEntrance : undefined)) {
        return null;
      }
      const next = projectPlacement(viewed, order, destination);
      if (next === viewed || (floor === 0 && order.type !== 'expand'
        && !keepsPlacementConnected(viewed, order, destination, shift?.entry))) {
        return null;
      }
      const saved = reconcileStory(saveFloorLayout(game, floor, next));
      const refreshed = floor === 0 && shift && order.type !== 'expand'
        ? campaignVisitorPlan(saved, shift.entry) : shift;
      set({ game: saved, shift: refreshed, order: null });
      save(saved);
      return { ...destination, color: spec.color };
    },
    cancelPlacement: () => set({ order: null }),
    confirmWallEdit: (key, tool) => {
      const { game: saved, floor, resetting, running } = get();
      if (resetting || (running && floor === 0)) {
        return null;
      }
      const game = gameOnFloor(saved, floor);
      const next = projectWallEdit(game, key, tool, floor === 0);
      const edge = roomEdges(game).get(key);
      if (!next || !edge) {
        return null;
      }
      commitViewedFloor(saved, floor, next);
      return edge;
    },
    confirmFurnitureEdit: ({ source: sourceCell, room, placement, id, name, purchase }) => {
      const { game: saved, floor, ready, running, order, resetting } = get();
      if (!ready || (running && floor === 0) || order || resetting) {
        return false;
      }
      const game = gameOnFloor(saved, floor);
      const shop = shopAt(game, room);
      const source = shopAt(game, sourceCell);
      const current = visitorPlan(game);
      if (!shop || !source || !current || saved.story?.active
        || (shop.kind === 0 && !hasStoryUnlock(saved, 'ramen-furniture'))
        || (purchase && !canBuyStoryFurniture(saved, shop.kind, name))) {
        return false;
      }
      const next = purchase ? projectStoryFurniturePurchase(game, shop, name, placement)
        : name === 'counter' ? projectCounterPlacement(game, current, shop, placement)
        : projectFurniturePlacement(game, current, source, id, placement, shop);
      if (!next) {
        return false;
      }
      commitViewedFloor(saved, floor, next);
      return true;
    },
    run: running => {
      const state = get();
      if (state.resetting || running === state.running) {
        return;
      }
      if (!running) {
        set({ running: false, shift: null, reservedEntrance: undefined });
        return;
      }
      const { game } = state;
      if (!state.ready || state.floor !== 0 || game.story?.active) return;

      const storyCustomer = needsStoryCustomer(game);
      if ((!storyCustomer && !game.traffic) || !hasStoryUnlock(game, 'open-ramen')) return;
      const plan = campaignVisitorPlan(game);
      if (!plan) return;
      const ramen = game.story && accessibleRamen(game, plan);
      if (game.story && !ramen) return;
      const shift: Shift = storyCustomer && ramen
        ? { ...plan, visits: ramen.seats, singleVisit: { servedAtStart: game.served } }
        : plan;
      if (shift.visits.length) {
        const { x, y } = shift.entry.outside;
        set({ running: true, shift, order: null, reservedEntrance: { x: Math.round(x), y: Math.round(y) } });
      }
    },
    completeVisit: (shop, equipment) => {
      const { game, shift, resetting } = get();
      if (resetting) return null;
      const room = shopAt(game, shop);
      if (game.story && (!room || room.kind !== shop.kind)) return null;
      const currentShop = room ?? shop;
      if (shift?.singleVisit) {
        if (game.served !== shift.singleVisit.servedAtStart || !currentShop.businessId || currentShop.businessId !== shop.businessId
          || !shift.visits.some(visit => visit.shop.businessId === currentShop.businessId)) return null;
      } else if (game.traffic <= 0 || (game.story && (!shift || needsStoryCustomer(game)
        || !hasStoryUnlock(game, 'open-ramen')))) {
        return null;
      }
      const traffic = shift?.singleVisit ? game.traffic : game.traffic - 1;
      commitGame(recordBusinessVisit(earn({ ...game, traffic }, currentShop, equipment), currentShop));
      return servicePayment(currentShop, equipment);
    },
    advanceDialogue: cursor => {
      const { game, ready, resetting } = get();
      if (!ready || resetting) return;
      const next = advanceTowerDialogue(game, cursor);
      if (next !== game) commitGame(next);
    },
    reset: async () => {
      const { ready, running, resetting, sandbox, developer } = get();
      if (!ready || running || resetting) {
        return false;
      }
      if (sandbox) {
        set({ game: sandboxGame(), floor: 0, order: null, error: '' });
        return true;
      }
      const game = syncCalendar(newStoryGame(), realClock);
      set({ resetting: true });
      try {
        await writeSave(game, developer ? 'developer' : 'campaign');
        set({ game, floor: 0, order: null, error: '' });
        return true;
      } catch {
        set({ error: 'Не удалось сбросить сохранение. Попробуй ещё раз.' });
        return false;
      } finally {
        set({ resetting: false });
      }
    }
  };
});

let loading: Promise<void> | undefined;

export function load() {
  loading ??= loadSession().finally(() => { loading = undefined; });
  return loading;
}

async function loadSession() {
  const developer = developerSession();
  try {
    let error = '';
    const game = await loadSlot(developer ? 'developer' : 'campaign', () => {
      error = 'Не удалось сохранить прогресс';
    });
    useGame.setState({ game, developer, simulationSpeed: 1, error });
  } catch {
    useGame.setState({ developer, error: 'Хранилище недоступно' });
  } finally {
    useGame.setState({ ready: true });
  }
}
