import type { Chef } from '../../lab/chef';
import type { Diners } from '../../lab/komachi';
import type { Cell } from '../../lab/path';
import type { FurnitureAction } from '../furnishings';
import type { HubWalk } from '../hub-walk';
import type { RoomPassage } from '../passage';
import type { Exit } from '../route';

export type Brush = CanvasRenderingContext2D;
export type Viewport = Readonly<{ scale: number; left: number; top: number }>;
export type DiningView = Readonly<Pick<Diners, 'visits' | 'walker' | 'carrier' | 'door' | 'sightlines'>>;
export type WalkView = Readonly<Pick<HubWalk, 'pos' | 'moving' | 'exit' | 'path' | 'previewPath'>>;

// The hub supplies live getters once. No snapshot or writable session per draw.
export type HubFrame = Viewport & Readonly<{
  cook: Chef['frame'];
  index: number;
  time: number;
  angle: number;
  quiet: boolean;
  carrying: boolean;
  trip: RoomPassage['trip'];
  planter: number;
  preview?: Cell | Exit;
  selecting: boolean;
  movement: WalkView;
  furniture: Readonly<Pick<FurnitureAction, 'current' | 'pose' | 'door' | 'slide'>>;
}>;
