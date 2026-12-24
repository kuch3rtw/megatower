import type { Item, Point, Sound } from '../world';

// Passage animations own their feedback. All other actions share the use effect.
type Result = Sound | false | 'transition' | { sound: Sound; scan?: boolean; record?: string };
export interface RouteRules {
  canApproach?(): boolean;
  blocked?(): boolean;
  direction?(from: Point, requested: number): number;
}

export interface UseRules {
  ready?(): boolean;
  check?(phase: 'order' | 'use'): boolean;
  readonly exitsLocker?: boolean;
  readonly ownEffect?: boolean;
  canPull?(target: Point): boolean;
  execute(target: Point, magnet: boolean, direction: number): Result;
}

export interface ItemCommand extends RouteRules, UseRules {
  label(): string;
  switched?(): boolean;
  acceptOrder?(direction: number): boolean;
  redirect?(): Item | undefined;
}

export type ItemCommands = Readonly<Record<Item, ItemCommand>>;
