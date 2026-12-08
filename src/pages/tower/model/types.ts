import type { DialogueCursor } from '../../../entities/story';
import type { TowerGame } from './calendar';
import type {
  Cell, CounterPlacement, FloorGrid, FurnitureSprite, RoomEdge, RoomStyle, Shop, visitorPlan, WallTool
} from '../../../entities/tower';
import type { developmentTools, trafficActivities } from './constants';

export type DevelopmentTool = keyof typeof developmentTools;
export type PlacementOrder = ({ type: 'build'; kind: number } | { type: 'move'; from: Cell } | { type: DevelopmentTool }) & {
  destination: Cell | null;
};

export type FurnitureEdit = {
  source: Cell;
  room: Cell;
  placement: CounterPlacement;
  id: string;
  name: FurnitureSprite;
  purchase?: boolean;
};

export type TrafficActivity = typeof trafficActivities[number]['name'];
type GeneratorDevelopment = { type: 'placement' } | { type: 'upgraded'; cell: Cell };

export type Shift = NonNullable<ReturnType<typeof visitorPlan>> & { singleVisit?: { servedAtStart: number } };

export type SimulationSpeed = 0 | 1 | 5 | 10 | 60;

export type GameStore = {
  game: TowerGame;
  floor: number;
  order: PlacementOrder | null;
  running: boolean;
  shift: Shift | null;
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
  syncDay: () => void;
  developer: boolean;
  simulationSpeed: SimulationSpeed;
  setDeveloper: (active: boolean) => Promise<boolean>;
  setSimulationSpeed: (speed: SimulationSpeed) => void;
  advanceCalendar: (target: number) => void;
  completeAllActivities: () => void;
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
  advanceDialogue: (cursor: DialogueCursor) => void;
  reset: () => Promise<boolean>;
};
