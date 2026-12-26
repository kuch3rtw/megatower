import type { Point, Item, Sound, Crossing, Passage } from '../world';

export type ItemOrder = { id: Item; state: boolean; dir: number; label: string; hideInside?: boolean; collectCase?: boolean };

export interface PlayerView {
  readonly pos: Point;
  readonly facing: number;
  readonly route: readonly Point[];
  readonly focus?: Item;
  readonly queued?: Readonly<ItemOrder>;
  readonly quiet: boolean;
  readonly hidden: boolean;
  readonly leavingLocker: boolean;
  readonly trail: readonly Point[];
  readonly walkSpeed: number;
}

export interface PlayerCommands {
  stop(): void;
  planWalk(to: Point, paused?: boolean, occupied?: Point): Point[] | undefined;
  go(to: Point, paused?: boolean, occupied?: Point): boolean;
  face(heading: number): void;
  relocate(to: Point, record?: boolean): void;
  headTo(to?: Point): void;
  finishStep(target: Point, record: boolean): void;
  select(item?: Item): void;
  approachItem(item: Item, route: Point[]): void;
  queueOrder(order: ItemOrder): void;
  takeOrder(): ItemOrder | undefined;
  cancelItem(item?: Item): void;
  exitLocker(paused: boolean): void;
  toggleHiding(): void;
  toggleQuiet(): void;
}

export interface RoutesView {
  clear(to: Point): boolean;
  blockedByVault(to: Point): boolean;
  prefix(append: false): Point[];
  prefix(append: boolean): readonly Point[];
  walkRoute(from: Point, to: Point, occupied?: Point): Point[] | undefined;
}

export interface LockerCommands {
  leaveLocker(paused: boolean): void;
  toggleLocker(): boolean;
}

export interface OrdersCommands {
  cancelRoom(): void;
  cancelTasks(): void;
  clearEntryHint(): void;
}

export interface PassagesView {
  exitFor(target: Point, item?: Item): Point | undefined;
  exit(id: Passage, from: Point): Point | undefined;
  readonly transit?: Readonly<Crossing>;
  readonly exposedAtTunnel: boolean;
  readonly waitingInside: boolean;
  readonly beforeVault: boolean;
  readonly progress: number;
}

export interface PassagesCommands {
  holdTunnel(): void;
  exitTowards(target: Point, item?: Item): boolean;
  cross(before: number): void;
  begin(id: Passage): boolean;
  beginClimb(crossing: Crossing): void;
  cancelVaultJump(): void;
}

export interface LiftView {
  readonly departing: boolean;
  readonly arrival: number;
  readonly ascending: boolean;
}

export interface LiftCommands {
  use(): false | Sound;
}
