import type { Cell, Footprint, Game, Shop } from './types';
import type { InteractionSlot } from './interaction-slots';
import type { fronts } from './visitor-route-config';

export type Node = { x: number; y: number; room: Cell; group: Shop[] | undefined };
export type Entry = { at: Cell; outside: Cell; direction: typeof fronts[number] };
export type Visit = { id: string; shop: Shop; path: Cell[]; slot: InteractionSlot };
export type Plan = { entry: Entry; visits: Visit[]; approaches: Set<string>; reachableRooms: Set<string> };
export type FloorPlan = { obstacles: Footprint[]; slots: InteractionSlot[] };
export type Quarter = Pick<Game, 'shops' | 'corridors' | 'roomDoors' | 'roomWalls'>;
