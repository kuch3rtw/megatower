import type { Point, Machine } from '../world';

export interface VaultView {
  readonly doorVisit?: 'scan' | 'inspected';
  readonly hasCard: boolean;
  readonly guardHasCard: boolean;
  readonly canOperateVault: boolean;
  readonly canScanCard: boolean;
  readonly vaultOccupied: boolean;
  readonly doorLocked: boolean;
  readonly shutterTravel: number;
  readonly open: boolean;
}

export interface VaultCommands {
  setVaultDoor(open: boolean): void;
  operateVault(scan: boolean, magnet: boolean): boolean;
  collectCard(): void;
  lockDoor(): void;
  beginScan(): void;
  finishInspection(): void;
  endVisit(): void;
}

export interface SecurityView {
  readonly circuit: 'armed' | 'off' | 'alarm';
  readonly passAlarm: boolean;
  readonly title: string;
  readonly alarm: boolean;
  readonly caseProtected: boolean;
  readonly diagnosticLeft: number;
  readonly diagnosticSeconds: number;
  readonly canDiagnose: boolean;
  readonly readingDispatch: boolean;
  readonly entryHintUntil: number;
  readonly missingReported: boolean;
  readonly dispatchAlert: boolean;
}

export interface SecurityCommands {
  checkSensors(): void;
  raiseAlarm(source: 'sensors' | 'pass'): void;
  explainEntry(): void;
  diagnose(): boolean;
  clearEntryHint(): void;
  reportMissing(): void;
  clearCargoAlert(): void;
  endDiagnostic(): void;
  disableCircuit(): void;
}

export interface ReceivingDoorView {
  readonly hasTen: boolean;
  readonly canEnterReceiving: boolean;
  readonly inside: boolean;
  readonly crossingRequested: boolean;
  readonly landing: Point;
  readonly progress: number;
  readonly hallTarget: Point;
  readonly thresholdWatched: boolean;
  readonly receivingBlocker: 'patrol' | 'duty' | 'watched' | undefined;
}

export interface ReceivingDoorCommands {
  cross(): void;
  requestCrossing(): void;
  cancelCrossing(): void;
  collectPass(): void;
  enterRoom(inBay: boolean): void;
}

export interface ReaderView {
  readonly atReader: boolean;
  readonly cardCheck: number;
}

export interface ReaderCommands {
  guardDoor(open: boolean): void;
}

export interface StationView {
  readonly order?: Machine;
  readonly radioCut: boolean;
  readonly divertingPatrol: boolean;
  spent(id: Machine): boolean;
  machineDelay(id: Machine): number;
  baySight(a: Point, b: Point): boolean;
  readonly cabinet: Readonly<{ openedAt?: number; collecting: boolean; empty: boolean }>;
}

export interface StationCommands {
  operate(id: Machine, paused?: boolean): void;
  purge(): void;
  collectSpare(paused?: boolean): void;
  cancelOrder(): void;
  cancelPickupAndOrder(): void;
}

export interface ZoneView {
  readonly receiving: boolean;
  readonly warehouse: boolean;
}
