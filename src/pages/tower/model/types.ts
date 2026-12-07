import type {
  Cell, CounterPlacement, FloorGrid, FurnitureSprite, Game, RoomEdge, RoomStyle, Shop, visitorPlan, WallTool
} from '../../../entities/tower';
import type { developmentTools, trafficActivities } from './constants';

export type DevelopmentTool = keyof typeof developmentTools;
export type PlacementOrder = ({ type: 'build'; kind: number } | { type: 'move'; from: Cell } | { type: DevelopmentTool }) & {
  destination: Cell | null;
};

type FurnitureEdit = {
  source: Cell;
  room: Cell;
  placement: CounterPlacement;
  id: string;
  name: FurnitureSprite;
  purchase?: boolean;
};

export type TrafficActivity = typeof trafficActivities[number]['name'];
type GeneratorDevelopment = { type: 'placement' } | { type: 'upgraded'; cell: Cell };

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
  selectFloor: (floor: number) => void;
  addFloor: () => boolean;
  developGenerator: () => GeneratorDevelopment | null;
  resizeViewedFloor: (grid: FloorGrid) => boolean;
  changeVenueStyle: (room: Cell, style: RoomStyle) => void;
  upgradeVenue: (room: Cell) => Shop[] | null;
  sellFurniture: (room: Cell, id: string) => boolean;
  completeActivity: (name: TrafficActivity) => void;
  advanceDay: () => void;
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
