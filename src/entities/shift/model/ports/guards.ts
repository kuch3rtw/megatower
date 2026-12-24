import type { GuardHandle, GuardView, Pursuit } from '../guard';
import type { Point, Mode } from '../world';

export interface GuardRoutesCommands {
  returnStep(from: Point, stop: Point): Point | undefined;
  planStep(dt: number): Point | undefined;
}

export interface HatchView {
  readonly hatchOpen: boolean;
  readonly checkingHatch: boolean;
  readonly inBeam: boolean;
  readonly guardingHatch: boolean;
  readonly searchingBelow: boolean;
  readonly approachingHatch: boolean;
}

export interface HatchCommands {
  reset(aimingBelow: boolean): void;
  holdSweep(dt: number): boolean;
}

export interface PatrolView {
  readonly mode: Mode;
  readonly target: Point;
  readonly next?: Point;
  readonly onRadio: boolean;
  readonly busy: boolean;
  readonly checkingRack: boolean;
}

export interface PatrolCommands {
  assign(mode: Mode, goal: Point, wait?: number): void;
  resume(): void;
  track(goal: Point): void;
  clearWaypoint(): void;
  rememberRackExit(exit?: Point): void;
  takeRackLead(): Point | undefined;
}

export interface ChaseCommands {
  onRoomChange(fromBay: boolean): void;
  follow(owner: GuardHandle, dt: number, contact: boolean): void;
}

export interface ChaseView {
  readonly incoming: boolean;
  readonly local: Readonly<Pursuit> | undefined;
  readonly detained: boolean;
}

export interface VisionView {
  line(guard: GuardView, p: Point, sight: boolean, ignore?: Point): boolean;
  visibleTo(guard: GuardView, p: Point, sight?: boolean, ignore?: Point): boolean;
  reach(guard: GuardView, p: Point): boolean;
  sees(p: Point, ignoreCart?: boolean, player?: boolean): boolean;
  readonly danger: boolean;
}

export interface VisionCommands {
  recordSighting(): void;
}

export interface RadioView {
  readonly reportUntil: number;
  readonly reportBy: boolean;
  readonly report: string;
}

export interface RadioCommands {
  notifyPartner(sender: boolean, room: boolean, point: Point): void;
  interrupt(): void;
}

export type AimFlash = { t: number; from: Point; to: Point };

export interface AimCommands {
  acquire(distance: number): void;
  advance(dt: number, contact: boolean): void;
  cancelShot(): void;
}
