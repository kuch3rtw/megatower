import type { RelayAction } from '../world';

export interface VentilationView {
  readonly ductKnown: boolean;
  readonly ductEnabled: boolean;
  readonly inside: boolean;
  readonly order?: RelayAction;
  readonly changingFloor: boolean;
  readonly descent: number;
}

export interface VentilationCommands {
  discoverGrate(): void;
  operate(action: RelayAction, paused?: boolean): void;
  changeLevel(inside: boolean): void;
  cancelOrder(): void;
}

export interface DevicesView {
  readonly cutting: boolean;
}

export interface DevicesCommands {
  operate(order: 'wires' | 'tools' | 'monitor' | 'valve'): void;
  finishCut(): void;
  releaseSteam(): void;
}

export interface LaddersCommands {
  changeFloor(bay?: boolean): void;
  exit(order: 'duct' | 'exit'): void;
}
