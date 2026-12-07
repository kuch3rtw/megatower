import type Phaser from 'phaser';
import type { Cell, Generator, InteractionSlot, RoomDoor, RoomEdge, Shop, Visit, WallOverrides, WallTool } from '../../../../entities/tower';
import type { GameStore } from '../../model/types';
import type { boothPlacement } from './booth-art';
import type { Point, TowerFixture } from './scene-art';
import type { GroundBounds } from './scene-depth';
import type { VisitorMotion } from './visitor-sprites';

export type TowerTool = TowerFixture | 'remove';
export type Visitor = { visit: Visit; style: number; paid: boolean; actor: Phaser.GameObjects.Container; label?: SceneLabel; prop?: Phaser.GameObjects.Graphics };
export type VisitorVisual = {
  actor: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Sprite | Phaser.GameObjects.Graphics;
  occupied?: { shop: Shop; slot: InteractionSlot };
  prop?: Phaser.GameObjects.Graphics;
  motion?: VisitorMotion;
};
export type InteriorLayers = {
  base: Phaser.GameObjects.Image;
  overlays: Phaser.GameObjects.Image[];
  booth?: ReturnType<typeof boothPlacement>['booth'];
  worker?: Point;
};
export type ScenePart = Phaser.GameObjects.Image | Phaser.GameObjects.Container | Phaser.GameObjects.Graphics;
export type Construction = { cells: Cell[]; floor: number; sandbox: boolean; preview: boolean; color: number;
  started: number; duration: number; room?: Cell;
  wall?: { edge: RoomEdge; tool: WallTool } };
export type Scenery = { bounds: GroundBounds; object: ScenePart };
export type SceneLabel = Point & { element: HTMLElement; width: number; height: number; alpha: number };

export type SceneSession = Pick<GameStore,
  'game' | 'floor' | 'order' | 'running' | 'shift' | 'reservedEntrance' | 'ready' | 'resetting' | 'sandbox'
  | 'simulationSpeed' | 'planPlacement' | 'confirmWallEdit' | 'confirmFurnitureEdit' | 'run' | 'completeVisit'
>;


export type FloorRenderState = {
  shops: Shop[];
  land: Cell[];
  corridors: Cell[];
  roomDoors?: RoomDoor[];
  roomWalls?: WallOverrides;
  generator?: Generator;
  layout: SceneSession['shift'];
  previewCell?: Cell;
  showStreetEntry: boolean;
  showLand: boolean;
};
