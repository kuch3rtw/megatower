import { create } from 'zustand';
import Dexie, { type Table } from 'dexie';
import {
  improveGenerator, GENERATOR_COST, build, buildCorridor, buildFloor, canBuild, canExpand, canMove, canOpenRoom, catalog, CORRIDOR_COST, expand,
  gameOnFloor, initial, LAND_COST, migrateBusinessZones, migrateFloorGrids, migrateRoomDoors, moveShop, sameCell, sandboxGame, saveFloorLayout, shopAt, type Cell, type Game
} from './engine';
import { campaignVisitorPlan, preservesPublicAccess, visitorPlan, type Entry } from '../scene/visitor-routes';

class SaveDB extends Dexie {
  saves!: Table<{ id: number; game: Game }, number>;

  constructor() {
    super('megatower');
    this.version(1).stores({ saves: 'id' });
  }
}

const db = new SaveDB();

export const developmentTools = {
  generator: { name: 'Генераторная', cost: GENERATOR_COST, color: 0xf6c776 },
  corridor: { name: 'Коридор', cost: CORRIDOR_COST, color: 0x7ef1ca },
  expand: { name: 'Участок', cost: LAND_COST, color: 0xf3cb85 }
};
type DevelopmentTool = keyof typeof developmentTools;
type PlacementOrder = ({ type: 'build'; kind: number } | { type: 'move'; from: Cell } | { type: DevelopmentTool }) & {
  destination: Cell | null;
};

export function placementKind(game: Game, order: PlacementOrder | null) {
  if (!order) {
    return null;
  }
  return order.type === 'build' ? order.kind : order.type === 'move' ? shopAt(game, order.from)?.kind ?? null : null;
}

export function placementSpec(game: Game, order: PlacementOrder | null) {
  if (order?.type === 'generator' || order?.type === 'corridor' || order?.type === 'expand') {
    return developmentTools[order.type];
  }
  const kind = placementKind(game, order);
  return kind === null ? null : catalog[kind];
}

export function canPlace(game: Game, order: PlacementOrder, cell: Cell, entrance?: Cell) {
  if (entrance && order.type !== 'expand' && sameCell(entrance, cell)) {
    return false;
  }
  switch (order.type) {
    case 'generator': return improveGenerator(game, cell) !== game;
    case 'build': return canBuild(game, cell.x, cell.y, order.kind);
    case 'move': return canMove(game, order.from, cell);
    case 'expand': return game.cash >= LAND_COST && canExpand(game, cell);
    case 'corridor': return game.cash >= CORRIDOR_COST && canOpenRoom(game, cell);
  }
}

export function projectPlacement(game: Game, order: PlacementOrder, destination: Cell): Game {
  switch (order.type) {
    case 'generator': return improveGenerator(game, destination);
    case 'build': return build(game, destination.x, destination.y, order.kind);
    case 'move': return moveShop(game, order.from, destination);
    case 'expand': return expand(game, destination);
    case 'corridor': return buildCorridor(game, destination);
  }
}

export function keepsPlacementConnected(game: Game, order: PlacementOrder, cell: Cell, entry?: Entry) {
  return order.type === 'expand' || preservesPublicAccess(game, projectPlacement(game, order, cell), entry);
}

type GameStore = {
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
  run: (running: boolean) => void;
  reset: () => Promise<boolean>;
};

export const useGame = create<GameStore>((set, get) => {
  let campaign: { game: Game; error: string } | undefined;
  function save(game: Game) {
    if (get().sandbox) {
      return;
    }
    void db.saves.put({ id: 1, game }).catch(() => set({ error: 'Не удалось сохранить прогресс' }));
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
        await db.saves.put({ id: 1, game });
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
    const saved = await db.saves.get(1);
    if (saved) {
      useGame.setState({ game: migrateBusinessZones(migrateFloorGrids(migrateRoomDoors(saved.game))) });
    }
  } catch {
    useGame.setState({ error: 'Хранилище недоступно' });
  } finally {
    useGame.setState({ ready: true });
  }
}
