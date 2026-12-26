import type { Point, Mod, Item, CaseState } from '../world';

export interface TargetsView {
  canInteract(id: Item): boolean;
  at(id: Item): Point;
  near(id: Item, p?: Point): boolean;
  readonly available: readonly Item[];
}

export interface ActionsCommands {
  interact(id: Item, paused?: boolean, requested?: 0 | 1 | -1): void;
}

export interface CargoView {
  readonly parcel: Readonly<CaseState>;
  readonly position: Point;
  readonly carried: boolean;
  readonly canPickUp: boolean;
  readonly inReceiving: boolean;
  readonly behindDoor: boolean;
  readonly viaReader: boolean;
  readonly acrossRail: boolean;
}

export interface CargoCommands {
  recover(): void;
  restore(delivery: boolean): void;
  pickUp(): void;
  catchAfterJump(): void;
  throwAcross(to: Point): void;
}

export interface EquipmentView {
  readonly extraChance: boolean;
  readonly boltsLeft: number;
  readonly optic: boolean;
  readonly armor: boolean;
  readonly chanceReady: boolean;
  readonly cloakLeft: number;
  readonly shieldUntil: number;
  magnetic(id: Item): boolean;
}

export interface EquipmentCommands {
  useChance(): void;
  activate(mod: Mod): boolean;
  breakArmor(until: number): void;
  collectBolt(): void;
  collectChance(): void;
  coolMagnet(time: number): void;
  disableOptic(): void;
}

export interface WarehousePropsView {
  readonly barrel: Point;
  readonly canShiftBarrel: boolean;
  readonly canService: boolean;
  muffled(p: Point): boolean;
  readonly cart: Point;
  readonly cartMoved: boolean;
  readonly power: boolean;
  readonly radioAt: number;
  canRoll(dir: number): boolean;
  pushDirection(from: Point, requested?: number): number;
}

export interface WarehousePropsCommands {
  shiftBarrel(): boolean;
  roll(p: Point, magnet: boolean, dir: number): boolean;
  toggleRadio(): void;
  togglePower(): void;
  restorePower(): void;
}

export interface TheftView {
  readonly pending: boolean;
  readonly behindGuard: boolean;
  readonly theftStep: Point | undefined;
  readonly canPrepareTheft: boolean;
}

export interface TheftCommands {
  cancel(): void;
}
