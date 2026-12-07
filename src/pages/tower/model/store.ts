import { create } from 'zustand';
import {
  buildFloor, campaignVisitorPlan, earn, gameOnFloor, initial, migrateBusinessZones, migrateFloorGrids,
  migrateRoomDoors, projectCounterPlacement, projectFurniturePlacement, projectFurniturePurchase, projectWallEdit,
  roomEdges, sameCell, sandboxGame, saveFloorLayout, servicePayment, shopAt, visitorPlan,
  type Cell, type CounterPlacement, type FurnitureSprite, type Game, type RoomEdge, type Shop, type WallTool
} from '../../../entities/tower';
import { readSave, writeSave } from '../api/save';
import {
  canPlace, keepsPlacementConnected, placementSpec, projectPlacement, type DevelopmentTool, type PlacementOrder
} from './placement';

type FurnitureEdit = {
  source: Cell;
  room: Cell;
  placement: CounterPlacement;
  id: string;
  name: FurnitureSprite;
  purchase?: boolean;
};

export type GameStore = {
  game: Game;
  floor: number;
  order: PlacementOrder | null;
  running: boolean;
  shift: ReturnType<typeof visitorPlan>;
  reservedEntrance?: Cell;
  ready: boolean;
  resetting: boolean;
  sandbox: boolean;
  error: string;
  set: (game: Game) => void;
  setViewedFloorGame: (game: Game) => void;
  selectFloor: (floor: number) => void;
  addFloor: () => boolean;
  select: (kind: number) => void;
  selectDevelopment: (tool: DevelopmentTool) => void;
  setSandbox: (active: boolean) => void;
  startMove: (from: Cell) => void;
  planPlacement: (cell: Cell) => void;
  confirmPlacement: () => (Cell & { color: number }) | null;
  cancelPlacement: () => void;
  confirmWallEdit: (key: string, tool: WallTool) => RoomEdge | null;
  confirmFurnitureEdit: (edit: FurnitureEdit) => boolean;
  run: (running: boolean) => void;
  completeVisit: (shop: Shop, equipment?: FurnitureSprite) => number | null;
  reset: () => Promise<boolean>;
};

export const useGame = create<GameStore>((set, get) => {
  let campaign: { game: Game; error: string } | undefined;
  function save(game: Game) {
    if (get().sandbox) {
      return;
    }
    void writeSave(game).catch(() => set({ error: 'Не удалось сохранить прогресс' }));
  }

  return {
    game: initial(),
    floor: 0,
    order: null,
    running: false,
    shift: null,
    ready: false,
    resetting: false,
    sandbox: false,
    error: '',
    set: game => {
      if (!get().resetting) {
        set({ game });
        save(game);
      }
    },
    setViewedFloorGame: edited => {
      const { game, floor, resetting } = get();
      if (!resetting) {
        get().set(saveFloorLayout(game, floor, edited));
      }
    },
    selectFloor: floor => {
      const state = get();
      if (state.ready && !state.resetting && Number.isInteger(floor)
        && floor >= 0 && floor <= (state.game.upperFloors?.length ?? 0)) {
        set({ floor, order: null });
      }
    },
    addFloor: () => {
      const { game, ready, resetting } = get();
      if (ready && !resetting) {
        const next = buildFloor(game);
        if (next !== game && next.upperFloors) {
          set({ game: next, order: null, floor: next.upperFloors.length });
          save(next);
          return true;
        }
      }
      return false;
    },
    select: kind => {
      const { ready, resetting, order } = get();
      if (ready && !resetting) {
        set({ order: order?.type === 'build' && order.kind === kind ? null : { type: 'build', kind, destination: null } });
      }
    },
    selectDevelopment: type => {
      const { ready, resetting } = get();
      if (ready && !resetting && (type !== 'generator' || get().floor === 0)) {
        set({ order: { type, destination: null } });
      }
    },
    setSandbox: active => {
      const { game, error, ready, running, resetting, sandbox } = get();
      if (!ready || running || resetting || sandbox === active) {
        return;
      }
      if (active) {
        campaign = { game, error };
        set({ game: sandboxGame(), floor: 0, sandbox: true, order: null, error: '' });
      } else if (campaign) {
        set({ ...campaign, floor: 0, sandbox: false, order: null });
        campaign = undefined;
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
      const saved = saveFloorLayout(game, floor, next);
      const refreshed = floor === 0 && shift && order.type !== 'expand'
        ? campaignVisitorPlan(saved, shift.entry) : shift;
      set({ game: saved, shift: refreshed, order: null });
      save(saved);
      return { ...destination, color: spec.color };
    },
    cancelPlacement: () => set({ order: null }),
    confirmWallEdit: (key, tool) => {
      const { game: saved, floor, resetting, running, setViewedFloorGame } = get();
      if (resetting || (running && floor === 0)) {
        return null;
      }
      const game = gameOnFloor(saved, floor);
      const next = projectWallEdit(game, key, tool, floor === 0);
      const edge = roomEdges(game).get(key);
      if (!next || !edge) {
        return null;
      }
      setViewedFloorGame(next);
      return edge;
    },
    confirmFurnitureEdit: ({ source: sourceCell, room, placement, id, name, purchase }) => {
      const { game: saved, floor, ready, running, order, resetting, setViewedFloorGame } = get();
      if (!ready || (running && floor === 0) || order || resetting) {
        return false;
      }
      const game = gameOnFloor(saved, floor);
      const shop = shopAt(game, room);
      const source = shopAt(game, sourceCell);
      const current = visitorPlan(game);
      if (!shop || !source || !current) {
        return false;
      }
      const next = purchase ? projectFurniturePurchase(game, shop, name, placement)
        : name === 'counter' ? projectCounterPlacement(game, current, shop, placement)
        : projectFurniturePlacement(game, current, source, id, placement, shop);
      if (!next) {
        return false;
      }
      setViewedFloorGame(next);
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
      if (state.floor !== 0 || !state.game.traffic) {
        return;
      }
      const shift = campaignVisitorPlan(state.game);
      if (shift?.visits.length) {
        const { x, y } = shift.entry.outside;
        set({ running: true, shift, order: null, reservedEntrance: { x: Math.round(x), y: Math.round(y) } });
      }
    },
    completeVisit: (shop, equipment) => {
      const { game, resetting, set: updateGame } = get();
      if (resetting || game.traffic <= 0) {
        return null;
      }
      const currentShop = shopAt(game, shop) ?? shop;
      updateGame(earn({ ...game, traffic: game.traffic - 1 }, currentShop, equipment));
      return servicePayment(currentShop, equipment);
    },
    reset: async () => {
      const { ready, running, resetting, sandbox } = get();
      if (!ready || running || resetting) {
        return false;
      }
      if (sandbox) {
        set({ game: sandboxGame(), floor: 0, order: null, error: '' });
        return true;
      }
      const game = initial();
      set({ resetting: true });
      try {
        await writeSave(game);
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

export async function load() {
  try {
    const saved = await readSave();
    if (saved) {
      useGame.setState({ game: migrateBusinessZones(migrateFloorGrids(migrateRoomDoors(saved))) });
    }
  } catch {
    useGame.setState({ error: 'Хранилище недоступно' });
  } finally {
    useGame.setState({ ready: true });
  }
}
