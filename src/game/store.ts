import { create } from 'zustand';
import Dexie, { type Table } from 'dexie';
import {
  build, buildCorridor, canBuild, canExpand, canMove, canOpenRoom, catalog, CORRIDOR_COST, expand,
  initial, landFor, LAND_COST, moveShop, sameCell, sandboxGame, shopAt, type Cell, type Game
} from './engine';

class SaveDB extends Dexie {
  saves!: Table<{ id: number; game: Game }, number>;

  constructor() {
    super('megatower');
    this.version(1).stores({ saves: 'id' });
  }
}

const db = new SaveDB();

export const developmentTools = {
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
  if (order?.type === 'corridor' || order?.type === 'expand') {
    return developmentTools[order.type];
  }
  const kind = placementKind(game, order);
  return kind === null ? null : catalog[kind];
}

export function canPlace(game: Game, order: PlacementOrder, cell: Cell) {
  switch (order.type) {
    case 'build': return canBuild(game, cell.x, cell.y, order.kind);
    case 'move': return canMove(game, order.from, cell);
    case 'expand': return game.cash >= LAND_COST && canExpand(game, cell);
    case 'corridor': return game.cash >= CORRIDOR_COST && canOpenRoom(game, cell);
  }
}

export function projectPlacement(game: Game, order: PlacementOrder, destination: Cell): Game {
  switch (order.type) {
    case 'build': return build(game, destination.x, destination.y, order.kind);
    case 'move': return moveShop(game, order.from, destination);
    case 'expand': return expand(game, destination);
    case 'corridor': return buildCorridor(game, destination);
  }
}

type GameStore = {
  game: Game;
  order: PlacementOrder | null;
  running: boolean;
  ready: boolean;
  resetting: boolean;
  sandbox: boolean;
  error: string;
  set: (game: Game) => void;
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
    order: null,
    running: false,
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
    select: kind => {
      const { ready, running, resetting, order } = get();
      if (ready && !running && !resetting) {
        set({ order: order?.type === 'build' && order.kind === kind ? null : { type: 'build', kind, destination: null } });
      }
    },
    selectDevelopment: type => {
      const { ready, running, resetting } = get();
      if (ready && !running && !resetting) {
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
        set({ game: sandboxGame(), sandbox: true, order: null, error: '' });
      } else if (campaign) {
        set({ ...campaign, sandbox: false, order: null });
        campaign = undefined;
      }
    },
    startMove: from => {
      const { game, ready, running, resetting } = get();
      if (ready && !running && !resetting && shopAt(game, from)) {
        set({ order: { type: 'move', from, destination: null } });
      }
    },
    planPlacement: cell => {
      const { game, order, ready, running, resetting } = get();
      if (ready && !running && !resetting && order && canPlace(game, order, cell)) {
        set({ order: { ...order, destination: cell } });
      }
    },
    confirmPlacement: () => {
      const { game, order, ready, running, resetting } = get();
      const destination = order?.destination;
      const spec = placementSpec(game, order);
      if (!ready || running || resetting || !order || !destination || !spec) {
        return null;
      }
      const next = projectPlacement(game, order, destination);
      if (next === game) {
        return null;
      }
      set({ game: next, order: null });
      save(next);
      return { ...destination, color: spec.color };
    },
    cancelPlacement: () => set({ order: null }),
    run: running => {
      if (!get().resetting) {
        set({ running, order: null });
      }
    },
    reset: async () => {
      const { ready, running, resetting, sandbox } = get();
      if (!ready || running || resetting) {
        return false;
      }
      if (sandbox) {
        set({ game: sandboxGame(), order: null, error: '' });
        return true;
      }
      const game = initial();
      set({ resetting: true });
      try {
        await db.saves.put({ id: 1, game });
        set({ game, order: null, error: '' });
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
      const land = landFor(saved.game);
      const existing = saved.game.shops.filter(shop => !land.some(slot => sameCell(slot, shop)));
      useGame.setState({ game: existing.length ? { ...saved.game, land: [...land, ...existing.map(({ x, y }) => ({ x, y }))] } : saved.game });
    }
  } catch {
    useGame.setState({ error: 'Хранилище недоступно' });
  } finally {
    useGame.setState({ ready: true });
  }
}
