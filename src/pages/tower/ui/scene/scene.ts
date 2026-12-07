import Phaser from 'phaser';
import { boothPlacement } from './booth-art';
import { drawCity } from './city-art';
import {
  canOpenRoom,
  catalog,
  demoBooth,
  firstBlock,
  gameOnFloor,
  groupRooms,
  landFor,
  expansionLots,
  sameCell,
  type Cell,
  type Game,
  type Generator,
  type RoomDoor,
  type Shop,
  type WallOverrides,
  type WallTool,
  corridorFurniture,
  counterSlots,
  doorway,
  furnitureId,
  floorCells,
  floorHeight,
  groupCounter,
  interiors,
  placedFootprint,
  roomFurniture,
  type Footprint,
  furnitureOffers,
  projectFurniturePurchase,
  projectWallEdit,
  roomEdgeKey,
  roomEdges,
  roomWallHeight,
  type RoomEdge,
  campaignVisitorPlan,
  chooseVisit,
  projectCounterPlacement,
  projectFurniturePlacement,
  sameVisitRoute,
  visitorPlan,
  type Entry,
  type Visit,
  SlotReservations,
  type InteractionSlot
} from '../../../../entities/tower';
import {
  corridorMaterial,
  drawCorridor,
  drawCorridorBench,
  drawQuarterWalkways,
  drawRoomAnchors,
  drawRoomFloor,
  drawRoomInterior,
  drawRoomWall,
  drawWallAnchors,
  floorMaterial
} from './room-art';
import { materialImage, preloadRoomMaterials, type MaterialLayer } from './room-materials';
import {
  box,
  cellAt,
  drawCellOutline,
  drawInteriorWork,
  drawPlatform,
  floorViewBounds,
  drawTowerFacade,
  drawTowerFixture,
  glow,
  groundAt,
  iso,
  line,
  polygon,
  sceneHeight,
  sceneWidth,
  tileHeight,
  tileWidth,
  top,
  towerFloorHeight,
  type Point,
  type TowerFixture
} from './scene-art';
import { groundBounds, occlusion, orderByOcclusion, type GroundBounds } from './scene-depth';
import { canPlace, placementSpec, projectPlacement } from '../../model/placement';
import type { GameStore } from '../../model/store';
import {
  previewCorridors,
  previewLand,
  previewShops,
  towerPreviewFloors,
  towerPreviewLand,
  towerPreviewStructure,
  venues,
  withTowerSupports
} from './venues';
import { interiorAtlases, interiorFrames, interiorSpritePlacement, type Furniture } from './interior-sprites';
import { footprintCorners, roomPoint } from './room-projection';
import { interiorLayerAt, interiorLayerCuts, occupiedLayer } from './interior-layers';
import {
  drawInteractionFrame,
  interactionMotions,
  seatedSpriteHip,
  visitorAnimation,
  visitorAtlases,
  visitorKey,
  visitorMotions,
  type VisitorMotion
} from './visitor-sprites';
import labelStyles from './labels.module.less';

const people = [0x73cadd, 0xe9a67c, 0xc98cec, 0x7eceb5];
const plazaView = { ...iso(2.5, 2.5), zoom: 2.4 };
const emptyCells: Cell[] = [];
const activities = [
  { mark: 'Ест лапшу', duration: 1500, theme: labelStyles['visitor-label--ramen'] },
  { mark: 'Играет', duration: 2100, theme: labelStyles['visitor-label--arcade'] },
  { mark: 'Выбирает', duration: 1750, theme: labelStyles['visitor-label--market'] }
];
const sceneryDepth = 200;
const interiorWorkStart = 0.31;
const interiorWorkEnd = 0.84;
const towerGroundEntry: Entry = { at: { x: 3.05, y: 3.5 }, outside: { x: 3.05, y: 3.76 }, direction: [0, 1] };
type TowerTool = TowerFixture | 'remove';
type Visitor = { visit: Visit; style: number; paid: boolean; actor: Phaser.GameObjects.Container; label?: SceneLabel; prop?: Phaser.GameObjects.Graphics };
type VisitorVisual = {
  actor: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Sprite | Phaser.GameObjects.Graphics;
  occupied?: { shop: Shop; slot: InteractionSlot };
  prop?: Phaser.GameObjects.Graphics;
  motion?: VisitorMotion;
};
type InteriorLayers = {
  base: Phaser.GameObjects.Image;
  overlays: Phaser.GameObjects.Image[];
  booth?: ReturnType<typeof boothPlacement>['booth'];
  worker?: Point;
};
type ScenePart = Phaser.GameObjects.Image | Phaser.GameObjects.Container | Phaser.GameObjects.Graphics;
type Construction = { cells: Cell[]; floor: number; sandbox: boolean; preview: boolean; color: number;
  started: number; duration: number; room?: Cell;
  wall?: { edge: RoomEdge; tool: WallTool } };
type Scenery = { bounds: GroundBounds; object: ScenePart };
type SceneLabel = Point & { element: HTMLElement; width: number; height: number; alpha: number };

function drawEntry(g: Phaser.GameObjects.Graphics, entry: Entry, open: boolean) {
  const { at: { x, y }, direction: [dx, dy] } = entry;
  const edge = (offset: number, height: number) => iso(x + dy * offset, y + dx * offset, height);
  const threshold = edge(0, floorHeight);
  glow(g, threshold.x, threshold.y, 22, 0x79efd1, 0.25);
  polygon(g, [edge(-0.15, 3.2), edge(0.15, 3.2), iso(x + dx * 0.25 + dy * 0.15, y + dy * 0.25 + dx * 0.15, 0),
    iso(x + dx * 0.25 - dy * 0.15, y + dy * 0.25 - dx * 0.15, 0)], 0x4d6371);
  const width = dx ? 0.12 : 0.36;
  const depth = dx ? 0.36 : 0.12;
  box(g, x - width / 2, y - depth / 2, width, depth, 0, floorHeight + 0.3, [0x537a83, 0x243b52, 0x32475c]);
  line(g, edge(-0.15, 3.5), edge(0.15, 3.5), 0x89eac9, 0.95, 1.2);
  if (!open) {
    polygon(g, [edge(-0.15, 3.5), edge(0.15, 3.5), edge(0.15, 22), edge(-0.15, 22)], 0x5c9eac, 0.38);
    line(g, edge(0, 4), edge(0, 22), 0x9ac4c3, 0.85, 0.8);
    line(g, edge(-0.10, 12), edge(0.10, 12), 0xc3e6e2, 0.55, 1);
  }
  for (const offset of [-0.17, 0.17]) {
    const [postX, postY] = [x + dy * offset, y + dx * offset];
    box(g, postX - 0.036, postY - 0.036, 0.072, 0.072, 3, 24, [0x759696, 0x304356, 0x4a6975]);
    line(g, edge(offset, 13), edge(offset, 20), 0xaafce0, 0.85, 1.2);
  }
  box(g, x - width / 2, y - depth / 2, width, depth, 21, 25, [0x78979c, 0x304356, 0x4a6975]);
  line(g, edge(-0.12, 23), edge(0.12, 23), open ? 0x8ef9d7 : 0xe7be87, 1, 1.45);
}

function drawPerson(g: Phaser.GameObjects.Graphics, x: number, y: number, coat: number, time: number) {
  const stride = Math.round(Math.sin(time * 0.021));
  g.fillStyle(0x000b1a, 0.5).fillEllipse(x, y, 7, 3);
  g.fillStyle(0x11192d).fillRect(x - 1.6, y - 3, 1.5, 3 + stride).fillRect(x + 0.3, y - 3, 1.5, 3 - stride);
  g.fillStyle(coat).fillRect(x - 2.4, y - 6.8, 4.8, 4);
  g.fillStyle(0xd6ac91).fillRect(x - 1.4, y - 8.6, 2.8, 2.5);
  g.fillStyle(0x1c2440).fillRect(x - 1.7, y - 9.4, 3.4, 1.45);
}

type SceneSession = Pick<GameStore,
  'game' | 'floor' | 'order' | 'running' | 'shift' | 'reservedEntrance' | 'ready' | 'resetting' | 'sandbox'
  | 'planPlacement' | 'confirmWallEdit' | 'confirmFurnitureEdit' | 'run' | 'completeVisit'
>;

export class Tower extends Phaser.Scene {
  private platform!: Phaser.GameObjects.Graphics;
  private parcel!: Phaser.GameObjects.Graphics;
  private towerFacade!: Phaser.GameObjects.Graphics;
  private towerEntry!: Phaser.GameObjects.Graphics;
  private towerFixtureArt!: Phaser.GameObjects.Graphics;
  private constructionArt!: Phaser.GameObjects.Graphics;
  private construction: Construction[] = [];
  private towerFloor: number | null = null;
  private displayedCampaignFloor = 0;
  private displayedTowerGame?: Game;
  private towerTool: TowerTool | null = null;
  private readonly towerFixtures = new Map<number, (Cell & { kind: TowerFixture })[]>();
  private shopLights!: Phaser.GameObjects.Graphics;
  private roomFloors!: Phaser.GameObjects.Graphics;
  private landFloor!: Phaser.GameObjects.Graphics;
  private floorMaterials!: Phaser.GameObjects.Container;
  private roomAnchors!: Phaser.GameObjects.Graphics;
  private furniturePreview!: Phaser.GameObjects.Graphics;
  private furnitureGhost?: Phaser.GameObjects.Image;
  private readonly layeredFurniture = new Map<string, InteriorLayers>();
  private readonly furnitureHits = new Map<Phaser.GameObjects.Image, { shop: Shop; id: string; name: Furniture; footprint: Footprint }>();
  private furnitureGroup?: Shop[];
  private furnitureItem?: { id: string; name: Furniture; base: Footprint; source: Cell; purchase?: true };
  private furnitureTarget?: { room: Cell; column: number; row: number };
  private furnitureRotated = false;
  private interiorGridVisible = false;
  private shopSprites: { shop: Shop; image: Phaser.GameObjects.Image | Phaser.GameObjects.Container; parts: ScenePart[]; walls: Phaser.GameObjects.Container[] }[] = [];
  private scenery: Scenery[] = [];
  private grid!: Phaser.GameObjects.Graphics;
  private cursor!: Phaser.GameObjects.Graphics;
  private atmosphere!: Phaser.GameObjects.Graphics;
  private rain!: Phaser.GameObjects.Graphics;
  private viewedFloor?: { saved: Game; floor: number; game: Game };
  private placementGuides?: {
    game: Game;
    land: Cell[];
    order: SceneSession['order'];
    entrance?: Cell;
    focusedRoom?: Cell;
    preview: boolean;
  };
  private wallGuides?: { game: Game; tool: WallTool | null; selection?: string; valid: boolean };
  private lastAtmosphereFrame = -Infinity;
  private atmosphereCorridors?: Cell[];
  private rainCount = 113;
  private displayedShops?: Shop[];
  private displayedLand?: Cell[];
  private displayedCorridors?: Cell[];
  private displayedDoors?: RoomDoor[];
  private displayedWalls?: WallOverrides;
  private wallTool: WallTool | null = null;
  private wallSelection?: string;
  private wallSelectionValid = false;
  private wallPreview!: Phaser.GameObjects.Graphics;
  private displayedPlacement: Cell | null = null;
  private drag?: { id: number; x: number; y: number; moved: boolean; left: boolean; furniture: boolean };
  private pinchDistance?: number;
  private entryFrame!: Phaser.GameObjects.Graphics;
  private entryOpen?: boolean;
  private visitorLayout: ReturnType<typeof visitorPlan> = null;
  private displayedShift: ReturnType<typeof visitorPlan> = null;
  private readonly reservations = new SlotReservations();
  private readonly visitors = new Map<number, Visitor>();
  private readonly labels = new Set<SceneLabel>();
  private readonly labelOrigin = new Phaser.Math.Vector2();
  private previewVisitors: VisitorVisual[] = [];
  private arrivalAt = 0;
  private visitorSequence = 0;
  private targetZoom = plazaView.zoom;
  private focusX = plazaView.x;
  private focusY = plazaView.y;

  constructor(
    private readonly getSession: () => SceneSession,
    private readonly preview: { current: boolean },
    private readonly labelLayer: HTMLElement,
    private readonly onInspect: (shop: Shop) => void,
    private readonly onFurnitureValidity: (valid: boolean, reason?: string) => void,
    private readonly onInspectFurniture: (shop: Shop, id: string, name: Furniture, footprint: Footprint, image: string, flipped: boolean) => void,
    private readonly onWallSelection: (valid: boolean, selected: boolean) => void,
    private readonly onLoadingProgress: (progress: number) => void,
    private readonly onFirstFrame: () => void
  ) {
    super('Tower');
  }

  preload() {
    this.onLoadingProgress(0);
    this.load.on(Phaser.Loader.Events.PROGRESS, this.onLoadingProgress);
    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      this.load.off(Phaser.Loader.Events.PROGRESS, this.onLoadingProgress);
      this.onLoadingProgress(1);
    });
    preloadRoomMaterials(this);
    for (const motion of visitorMotions) {
      this.load.image(`visitor-atlas-${motion}`, visitorAtlases[motion].url);
    }
    for (const [atlas, url] of Object.entries(interiorAtlases)) {
      this.load.image(`interior-${atlas}`, url);
    }
    for (const venue of venues) {
      this.load.image(venue.key, venue.board);
    }
  }

  create() {
    const camera = this.cameras.main;
    this.resetZoom();
    camera.setZoom(this.targetZoom).centerOn(this.focusX, this.focusY);
    this.viewedFloor = undefined;
    this.placementGuides = undefined;
    this.wallGuides = undefined;
    this.lastAtmosphereFrame = -Infinity;
    this.atmosphereCorridors = undefined;
    this.rainCount = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0
      : window.matchMedia('(pointer: coarse)').matches ? 48 : 113;
    this.displayedShops = undefined;
    this.displayedLand = undefined;
    this.displayedCorridors = undefined;
    this.displayedPlacement = null;
    this.shopSprites = [];
    this.construction = [];
    this.scenery = [];
    this.drag = undefined;
    this.visitors.clear();
    this.reservations.clear();
    this.previewVisitors = [];
    this.arrivalAt = 0;
    this.visitorSequence = 0;
    this.pinchDistance = undefined;
    let viewportWidth = this.scale.gameSize.width;
    const resize = (size: Phaser.Structs.Size) => {
      camera.setSize(size.width, size.height);
      if (size.width !== viewportWidth) {
        viewportWidth = size.width;
        this.resetZoom();
      }
    };
    this.scale.on('resize', resize);
    camera.on(Phaser.Cameras.Scene2D.Events.POST_RENDER, this.positionLabels, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', resize);
      camera.off(Phaser.Cameras.Scene2D.Events.POST_RENDER, this.positionLabels, this);
      this.labels.forEach(label => label.element.remove());
      this.labels.clear();
    });

    drawCity(this.add.graphics().setDepth(-10));
    this.platform = this.add.graphics();
    drawPlatform(this.platform);
    const parcel = this.parcel = this.add.graphics().setDepth(2);
    this.towerFacade = this.add.graphics().setDepth(2);
    this.towerEntry = this.add.graphics().setDepth(5);
    this.towerFixtureArt = this.add.graphics().setDepth(98);
    this.constructionArt = this.add.graphics().setDepth(740);
    drawQuarterWalkways(parcel);
    polygon(parcel, top(1.43, 1.43, 2.14, 2.14, 0), 0x182439);
    polygon(parcel, top(1.5, 1.5, 2, 2, 1), 0x536477);
    for (const cell of firstBlock) {
      polygon(parcel, top(cell.x - 0.48, cell.y - 0.48, 0.96, 0.96, 2), 0x313d4d);
    }
    for (const venue of venues) {
      this.textures.get(venue.key).setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
    this.grid = this.add.graphics().setDepth(4);
    this.landFloor = this.add.graphics().setDepth(3);
    this.cursor = this.add.graphics().setDepth(95);
    this.shopLights = this.add.graphics().setDepth(6);
    this.roomFloors = this.add.graphics().setDepth(90);
    this.floorMaterials = this.add.container().setDepth(91);
    this.roomAnchors = this.add.graphics().setDepth(750).setVisible(this.interiorGridVisible);
    this.furniturePreview = this.add.graphics().setDepth(751);
    this.atmosphere = this.add.graphics().setDepth(180);
    this.entryFrame = this.add.graphics();
    this.wallPreview = this.add.graphics().setDepth(754);
    this.rain = this.add.graphics().setDepth(1400);
    this.prepareInteriorSprites();
    this.prepareVisitorSprites();
    // The scene uses the smaller canvas textures after extracting the atlas frames.
    for (const key of [
      ...Object.keys(interiorAtlases).map(atlas => `interior-${atlas}`),
      ...visitorMotions.map(motion => `visitor-atlas-${motion}`)
    ]) {
      if (this.textures.exists(key)) this.textures.remove(key);
    }

    this.input.on('wheel', (pointer: Phaser.Input.Pointer, _objects: unknown, _x: number, y: number) => {
      this.zoomBy(-y * 0.0007, pointer.x, pointer.y);
    });
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.updatePinch()) {
        return;
      }
      if (pointer.button === 0 || pointer.button === 1) {
        const furniture = pointer.button === 0 && this.pickFurnitureCell(camera.getWorldPoint(pointer.x, pointer.y));
        this.drag = { id: pointer.id, x: pointer.x, y: pointer.y, moved: false, left: pointer.button === 0, furniture };
      }
    });
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (this.updatePinch()) {
        return;
      }
      const drag = this.drag;
      if (!drag || drag.id !== pointer.id || !pointer.isDown) {
        return;
      }
      if (drag.furniture) {
        this.pickFurnitureCell(camera.getWorldPoint(pointer.x, pointer.y), true);
        return;
      }
      const dx = pointer.x - drag.x;
      const dy = pointer.y - drag.y;
      if (drag.moved || Math.hypot(dx, dy) >= 7) {
        this.moveFocus(this.focusX - dx / camera.zoom, this.focusY - dy / camera.zoom);
        drag.x = pointer.x;
        drag.y = pointer.y;
        drag.moved = true;
      }
    });
    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      this.pinchDistance = undefined;
      const drag = this.drag;
      this.drag = undefined;
      if (drag?.id !== pointer.id || !drag.left || drag.moved || drag.furniture || this.furnitureGroup) {
        return;
      }
      const point = camera.getWorldPoint(pointer.x, pointer.y);
      if (this.towerFloor !== null && this.towerTool) {
        this.placeTowerFixture(cellAt({ x: point.x, y: point.y + floorHeight }));
        return;
      }
      const state = this.getSession();
      if (this.wallTool && !this.preview.current) {
        this.pickWall(point);
        return;
      }
      if (state.order && !this.preview.current) {
        state.planPlacement(cellAt(point));
      } else {
        const furniture = this.clickedFurniture(point);
        if (furniture) {
          this.onInspectFurniture(furniture.shop, furniture.id, furniture.name, furniture.footprint, furniture.image, furniture.flipped);
          return;
        }
        const shop = this.clickedShop(point);
        if (shop) {
          this.onInspect(shop);
        }
      }
    });
    this.input.on('pointerupoutside', () => {
      this.pinchDistance = undefined;
      this.drag = undefined;
    });
    this.events.once(Phaser.Scenes.Events.POST_UPDATE, () => {
      this.game.events.once(Phaser.Core.Events.POST_RENDER, this.onFirstFrame);
    });
  }

  setWallTool(tool: WallTool | null) {
    this.wallTool = tool;
    this.wallSelection = undefined;
    this.wallSelectionValid = false;
    this.onWallSelection(false, false);
  }

  private wallPoint(edge: RoomEdge, along: number, height = 0) {
    return edge.axis === 'x' ? roomPoint(edge.anchor, along, 0, height) : roomPoint(edge.anchor, 0, along, height);
  }

  private pickWall(point: Point) {
    const { game, floor } = this.getSession();
    const viewed = gameOnFloor(game, floor);
    let distance = 15 / this.cameras.main.zoom;
    let selected: string | undefined;
    for (const [key, edge] of roomEdges(viewed)) {
      if (edge.exterior) continue;
      const a = this.wallPoint(edge, 0);
      const b = this.wallPoint(edge, floorCells);
      const x = b.x - a.x, y = b.y - a.y;
      const amount = Phaser.Math.Clamp(((point.x - a.x) * x + (point.y - a.y) * y) / (x * x + y * y), 0, 1);
      const error = Math.hypot(point.x - a.x - amount * x, point.y - a.y - amount * y);
      if (error < distance) {
        selected = key;
        distance = error;
      }
    }
    this.wallSelection = selected;
    this.wallSelectionValid = Boolean(selected && this.wallTool && projectWallEdit(viewed, selected, this.wallTool, floor === 0));
    this.onWallSelection(this.wallSelectionValid, Boolean(selected));
  }

  confirmWallEdit() {
    if (!this.wallTool || !this.wallSelection || this.preview.current) return false;
    const edge = this.getSession().confirmWallEdit(this.wallSelection, this.wallTool);
    if (!edge) return false;
    const removing = this.wallTool === 'remove';
    this.animateConstruction([], removing ? 0xffbd88 : 0x9bffe9, 680, undefined, { edge, tool: this.wallTool });
    this.setWallTool(null);
    return true;
  }

  private drawWallTool(game: Game) {
    const tool = this.wallTool;
    const selection = this.wallSelection;
    const valid = this.wallSelectionValid;
    const previous = this.wallGuides;
    if (previous?.tool === tool && (!tool || (previous.game === game && previous.selection === selection && previous.valid === valid))) {
      return;
    }
    this.wallGuides = { game, tool, selection, valid };
    this.wallPreview.clear();
    if (!this.wallTool) return;
    for (const [key, edge] of roomEdges(game)) {
      if (edge.exterior) continue;
      const selected = this.wallSelection === key;
      const solid = this.wallTool === 'wall';
      const door = this.wallTool === 'door';
      const a = this.wallPoint(edge, 0, selected && solid ? 0.1 : 0);
      const b = this.wallPoint(edge, floorCells, selected && solid ? 0.1 : 0);
      const color = selected ? (this.wallSelectionValid ? 0x91fbed : 0xff8292) : 0x749aa4;
      if (selected && door) {
        line(this.wallPreview, a, this.wallPoint(edge, 1), color, 1, 3);
        line(this.wallPreview, this.wallPoint(edge, floorCells - 1), b, color, 1, 3);
        line(this.wallPreview, this.wallPoint(edge, 1), this.wallPoint(edge, floorCells - 1), color, 0.45, 1);
      } else {
        line(this.wallPreview, a, b, color, selected ? 1 : 0.58, selected ? 3 : 1);
      }
    }
  }

  private updatePinch() {
    const { pointer1, pointer2 } = this.input;
    if (!pointer1.isDown || !pointer2.isDown) {
      return false;
    }
    this.drag = undefined;
    const distance = Math.hypot(pointer1.x - pointer2.x, pointer1.y - pointer2.y);
    if (this.pinchDistance && distance > 0) {
      this.zoomBy(this.targetZoom * (distance / this.pinchDistance - 1), (pointer1.x + pointer2.x) / 2, (pointer1.y + pointer2.y) / 2);
    }
    this.pinchDistance = distance || undefined;
    return true;
  }

  private viewBounds(focusOnRooms = false) {
    const { game, floor, order } = this.getSession();
    const viewed = gameOnFloor(game, floor);
    const occupied = viewed.shops.length ? viewed.shops : viewed.corridors ?? [];
    const land = this.towerFloor !== null ? towerPreviewLand : this.preview.current ? previewLand
      : order?.type === 'expand' ? [...landFor(viewed), ...expansionLots(viewed)]
        : focusOnRooms && occupied.length ? occupied : landFor(viewed);
    const lift = (this.towerFloor ?? (this.preview.current ? 0 : floor)) * towerFloorHeight;
    return floorViewBounds(land, lift);
  }

  private moveFocus(x: number, y: number) {
    const bounds = this.viewBounds();
    this.focusX = Phaser.Math.Clamp(x, bounds.minX - 240, bounds.maxX + 240);
    this.focusY = Phaser.Math.Clamp(y, bounds.minY - 150, bounds.maxY + 150);
  }

  zoomBy(amount: number, x = this.cameras.main.width / 2, y = this.cameras.main.height / 2) {
    const { width, height } = this.cameras.main;
    const zoom = Phaser.Math.Clamp(this.targetZoom + amount, this.overviewZoom() * 0.50, 3.25);
    const shift = 1 / this.targetZoom - 1 / zoom;
    this.moveFocus(this.focusX + (x - width / 2) * shift, this.focusY + (y - height / 2) * shift);
    this.targetZoom = zoom;
  }

  private overviewZoom(bounds = this.viewBounds(), roomView = false) {
    const { width, height } = this.scale.gameSize;
    return Math.min(width / ((roomView ? 114 : 132) + bounds.maxX - bounds.minX),
      height / ((roomView ? 118 : 137) + bounds.maxY - bounds.minY), roomView ? 2.85 : plazaView.zoom);
  }

  private thumbnails = new Map<string, string>();
  itemThumbnail(name: string) {
    const key = `interior-sprite-${name}`;
    if (!this.textures.exists(key)) return undefined;
    if (!this.thumbnails.has(key)) this.thumbnails.set(key, this.textures.getBase64(key));
    return this.thumbnails.get(key);
  }

  private focusedRoom?: Cell;

  focusRoom(cell: Cell) {
    this.focusedRoom = cell;
    const previous = { zoom: this.targetZoom, x: this.focusX, y: this.focusY };
    const { width, height } = this.scale.gameSize;
    this.targetZoom = Math.min(3.25, width / (tileWidth * 1.3), height * 0.38 / tileHeight);
    const point = iso(cell.x, cell.y, 14);
    this.moveFocus(point.x, point.y + height * 0.18 / this.targetZoom);
    return () => {
      this.focusedRoom = undefined;
      this.targetZoom = previous.zoom;
      this.moveFocus(previous.x, previous.y);
    };
  }

  resetZoom(fullParcel = false) {
    const { order } = this.getSession();
    const roomView = !fullParcel && !this.preview.current && order?.type !== 'expand';
    const bounds = this.viewBounds(roomView);
    this.targetZoom = this.overviewZoom(bounds, roomView);
    this.moveFocus((bounds.minX + bounds.maxX) / 2, (bounds.minY + bounds.maxY) / 2);
  }

  showTowerFloor(floor: number | null) {
    this.towerFloor = floor;
    this.displayedTowerGame = undefined;
    this.platform.setY((floor ?? 0) * towerFloorHeight);
    this.parcel.setVisible(floor === null);
    this.drawTowerStructure();
    this.towerEntry.clear();
    if (floor !== null) {
      if (floor > 0) {
        this.towerEntry.setY(floor * towerFloorHeight);
        drawEntry(this.towerEntry, towerGroundEntry, true);
      }
    } else {
      this.towerTool = null;
    }
    this.drawTowerFixtures();
    this.resetZoom();
  }

  private drawTowerStructure() {
    this.towerFacade.clear();
    if (this.towerFloor !== null) {
      drawTowerFacade(this.towerFacade, towerPreviewStructure(this.towerFloor, this.towerFixtures), towerGroundEntry.at);
    }
  }

  private drawCampaignTower(game: Game, floor: number) {
    this.platform.setY(floor * towerFloorHeight);
    this.parcel.setVisible(floor === 0);
    this.towerFacade.clear();
    this.towerEntry.clear();
    if (floor === 0) {
      return;
    }
    const levels = Array.from({ length: floor + 1 }, (_, index) => {
      const layout = gameOnFloor(game, index);
      const built = [...layout.shops.map(({ x, y }) => ({ x, y, kind: 'room' as const })),
        ...(layout.corridors ?? []).map(({ x, y }) => ({ x, y, kind: 'corridor' as const })),
        ...(layout.generator ? [{ ...layout.generator, kind: 'fixture' as const }] : [])];
      return index === floor ? [...built, ...landFor(layout).filter(cell => !built.some(room => sameCell(room, cell)))
        .map(cell => ({ ...cell, kind: 'fixture' as const }))] : built;
    });
    const entry = (this.getSession().shift ?? campaignVisitorPlan(game))?.entry;
    drawTowerFacade(this.towerFacade, withTowerSupports(levels), entry?.at ?? { x: Infinity, y: Infinity });
    if (entry) {
      this.towerEntry.setY(floor * towerFloorHeight);
      drawEntry(this.towerEntry, entry, false);
    }
  }

  flashNewFloor() {
    const { game, floor } = this.getSession();
    const cells = [...landFor(gameOnFloor(game, floor))].sort((a, b) => a.x + a.y - b.x - b.y);
    this.animateConstruction(cells, 0x8ff7dd, 3300);
  }

  setTowerTool(tool: TowerTool | null) {
    this.towerTool = tool;
    this.drawTowerFixtures();
  }

  private towerFixtureCells(floor: number) {
    const plan = towerPreviewFloors[floor];
    return towerPreviewLand.filter(cell => !plan.shops.some(shop => sameCell(cell, shop))
      && !plan.corridors.some(corridor => sameCell(cell, corridor)));
  }

  private placeTowerFixture(cell: Cell) {
    if (this.towerFloor === null || !this.towerTool || !this.towerFixtureCells(this.towerFloor).some(lot => sameCell(lot, cell))) {
      return;
    }
    const items = (this.towerFixtures.get(this.towerFloor) ?? []).filter(item => !sameCell(item, cell));
    if (this.towerTool !== 'remove') {
      items.push({ ...cell, kind: this.towerTool });
    }
    this.towerFixtures.set(this.towerFloor, items);
    this.drawTowerStructure();
    this.drawTowerFixtures();
    if (this.towerTool !== 'remove') {
      this.animateConstruction([cell], 0x8ff7dd, this.towerTool === 'lift' ? 2400 : 1500);
    }
  }

  private drawTowerFixtures() {
    this.towerFixtureArt.clear();
    if (this.towerFloor === null) {
      return;
    }
    const items = this.towerFixtures.get(this.towerFloor) ?? [];
    if (this.towerTool) {
      const cells = this.towerTool === 'remove' ? items : this.towerFixtureCells(this.towerFloor);
      for (const cell of cells) {
        const bounds = top(cell.x - 0.46, cell.y - 0.46, 0.92, 0.92, 3);
        this.towerFixtureArt.lineStyle(1.3, this.towerTool === 'remove' ? 0xf38f9e : 0x7ae7ce, 0.92).strokePoints(bounds, true);
      }
    }
    for (const item of items) {
      drawTowerFixture(this.towerFixtureArt, item, item.kind);
    }
  }

  setInteriorGrid(visible: boolean) {
    this.interiorGridVisible = visible;
    this.roomAnchors?.setVisible(visible);
  }

  beginFurniturePlacement(room: Shop, id: string) {
    const state = this.getSession();
    const shops = gameOnFloor(state.game, state.floor).shops;
    const group = groupRooms(shops).find(items => items.some(item => sameCell(item, room)));
    const shop = group?.find(item => sameCell(item, room));
    if (!group || !shop || !this.furniturePreview) {
      return false;
    }
    const counter = id === 'counter' && shop.kind === 0 ? groupCounter(group) : null;
    const item = counter ? { id, name: 'counter' as const, base: interiors.kitchen.furnished, placement: counter.placement }
      : roomFurniture(shop, group.indexOf(shop)).find(entry => entry.id === id);
    if (!item) {
      return false;
    }
    this.furnitureItem = { ...item, source: counter?.shop ?? shop };
    this.furnitureGroup = counter ? group : shops.filter(room => room.kind === shop.kind);
    this.furnitureRotated = item.placement.rotated;
    this.furnitureTarget = { room: counter?.shop ?? shop, column: item.placement.column, row: item.placement.row };
    this.drawFurniturePreview();
    return true;
  }

  beginFurniturePurchase(room: Shop, name: Furniture) {
    const { game, floor } = this.getSession();
    const shop = gameOnFloor(game, floor).shops.find(item => sameCell(item, room));
    const offer = shop && furnitureOffers(shop).find(item => item.name === name);
    if (!shop || !offer || !this.furniturePreview) return false;
    this.furnitureItem = { id: name, name, base: offer.base, source: shop, purchase: true };
    this.furnitureGroup = [shop];
    this.furnitureTarget = undefined;
    this.furnitureRotated = false;
    this.drawFurniturePreview();
    return true;
  }

  cancelFurniturePlacement() {
    this.furnitureGroup = undefined;
    this.furnitureItem = undefined;
    this.furnitureTarget = undefined;
    this.furniturePreview?.clear();
    this.furnitureGhost?.setVisible(false);
    this.onFurnitureValidity(false);
  }

  rotateFurniturePreview() {
    this.furnitureRotated = !this.furnitureRotated;
    this.drawFurniturePreview();
  }

  confirmFurniturePlacement() {
    const target = this.furnitureTarget;
    const item = this.furnitureItem;
    if (!target || !item || this.preview.current || !this.furnitureGroup?.some(room => sameCell(room, target.room))) {
      return false;
    }
    const placement = { column: target.column, row: target.row, rotated: this.furnitureRotated };
    if (!this.getSession().confirmFurnitureEdit({ ...item, room: target.room, placement })) {
      return false;
    }
    this.cancelFurniturePlacement();
    this.animateConstruction([target.room], 0x8ff7dd, 440);
    return true;
  }

  private pickFurnitureCell(point: Point, dragging = false) {
    if (!this.furnitureGroup) {
      return false;
    }
    const floor = groundAt({ x: point.x, y: point.y + floorHeight });
    const room = { x: Math.floor(floor.x + 0.5), y: Math.floor(floor.y + 0.5) };
    if (!dragging && !this.furnitureGroup.some(shop => sameCell(shop, room))) {
      return false;
    }
    const column = Math.floor((floor.x - room.x + 0.5) * floorCells);
    const row = Math.floor((floor.y - room.y + 0.5) * floorCells);
    if (!this.furnitureTarget || !sameCell(this.furnitureTarget.room, room)
      || column !== this.furnitureTarget.column || row !== this.furnitureTarget.row) {
      this.furnitureTarget = { room, column, row };
      this.drawFurniturePreview();
    }
    return true;
  }

  private drawFurniturePreview() {
    const g = this.furniturePreview;
    g.clear();
    this.furnitureGhost?.setVisible(false);
    const item = this.furnitureItem;
    if (!this.furnitureTarget || !item) {
      this.onFurnitureValidity(false);
      return;
    }
    const { room, column, row } = this.furnitureTarget;
    const target = this.shopSprites.find(({ shop }) => sameCell(shop, room));
    const placement = { column, row, rotated: this.furnitureRotated };
    const footprint = placedFootprint(item.base, placement);
    const quarter = this.displayedShops && { shops: this.displayedShops, corridors: this.displayedCorridors, roomDoors: this.displayedDoors, roomWalls: this.displayedWalls };
    const source = quarter?.shops.find(shop => sameCell(shop, item.source));
    const allowedRoom = target?.image instanceof Phaser.GameObjects.Container && this.furnitureGroup?.some(shop => sameCell(shop, room));
    const state = this.getSession();
    const currentGame = gameOnFloor(state.game, state.floor);
    let reason = allowedRoom ? 'Для этого положения нет доступного прохода.' : 'Выбери комнату того же типа.';
    const accessible = Boolean(allowedRoom && target && (item.purchase
      ? projectFurniturePurchase(currentGame, room, item.name, placement)
      : quarter && source && this.visitorLayout && (item.name === 'counter'
        ? projectCounterPlacement(quarter, this.visitorLayout, target.shop, placement)
        : projectFurniturePlacement(quarter, this.visitorLayout, source, item.id, placement, target.shop, message => { reason = message; }))));
    this.onFurnitureValidity(accessible, accessible ? undefined : reason);
    const color = accessible ? 0x78ebcc : 0xff8292;
    const corners = footprintCorners(room, footprint);
    polygon(g, corners, color, 0.28);
    g.lineStyle(2, color, 1).strokePoints(corners, true);
    const texture = `interior-sprite-${item.name}`;
    if (this.textures.exists(texture)) {
      this.furnitureGhost ??= this.add.image(0, 0, texture).setDepth(752).setAlpha(0.65);
      this.furnitureGhost.setTexture(texture);
      const fit = item.name === 'booth' ? boothPlacement(room, footprint, this.furnitureRotated)
        : interiorSpritePlacement(interiorFrames[item.name], room, footprint, this.furnitureRotated);
      this.furnitureGhost.setPosition(fit.point.x, fit.point.y).setVisible(true).setFlipX(this.furnitureRotated)
        .setOrigin(fit.originX, fit.originY).setDisplaySize(fit.width, fit.height);
    }
  }

  animateConstruction(cells: Cell[], color: number, duration: number, room?: Cell, wall?: Construction['wall']) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const { floor, sandbox } = this.getSession();
    this.construction.push({ cells, color, duration, room, wall, floor: this.towerFloor ?? floor,
      sandbox, preview: this.preview.current, started: this.time.now });
  }

  private drawConstruction(time: number, floor: number, sandbox: boolean) {
    if (!this.construction.length) return this.construction;
    const g = this.constructionArt;
    g.clear();
    this.construction = this.construction.filter(effect => time < effect.started + effect.duration);
    const active = this.construction.filter(effect => effect.floor === (this.towerFloor ?? floor)
      && effect.sandbox === sandbox && effect.preview === this.preview.current);
    for (const effect of active) {
      const progress = (time - effect.started) / effect.duration;
      if (effect.wall) {
        const { edge, tool } = effect.wall;
        const fade = Math.sin(progress * Math.PI);
        const height = roomWallHeight(edge) * (tool === 'remove' ? 1 - progress : progress);
        const a = this.wallPoint(edge, 0, height);
        const b = this.wallPoint(edge, floorCells, height);
        const opening = tool === 'door' ? doorway : tool === 'remove' ? edge.opening : undefined;
        if (opening) {
          line(g, a, this.wallPoint(edge, opening.start, height), effect.color, fade, 2);
          line(g, this.wallPoint(edge, opening.end, height), b, effect.color, fade, 2);
        } else {
          line(g, a, b, effect.color, fade, 2);
        }
        for (const along of [0.5, floorCells / 2, floorCells - 0.5]) {
          if (opening && along > opening.start && along < opening.end) continue;
          const point = this.wallPoint(edge, along, height);
          glow(g, point.x, point.y, 10 + progress * 7, effect.color, fade * 0.2);
        }
        continue;
      }
      if (effect.room) {
        if (progress >= interiorWorkStart && progress < interiorWorkEnd) {
          drawInteriorWork(g, effect.room, (progress - interiorWorkStart) / (interiorWorkEnd - interiorWorkStart));
        } else if (progress >= interiorWorkEnd) {
          const light = iso(effect.room.x, effect.room.y, 13);
          glow(g, light.x, light.y, 33, 0xffc786, Math.sin((progress - interiorWorkEnd) / (1 - interiorWorkEnd) * Math.PI) * 0.22);
        }
        continue;
      }
      for (const [index, cell] of effect.cells.entries()) {
        const phase = Phaser.Math.Clamp(progress * 1.5 - index / effect.cells.length * 0.45, 0, 1);
        if (phase <= 0 || phase >= 1) continue;
        const fade = Math.sin(phase * Math.PI);
        const corners = top(cell.x - 0.47, cell.y - 0.47, 0.94, 0.94, floorHeight + 0.2);
        polygon(g, corners, effect.color, fade * 0.13);
        g.lineStyle(1.3, effect.color, fade * 0.78).strokePoints(corners, true);
        const point = iso(cell.x, cell.y, floorHeight + phase * 14);
        if (effect.cells.length < 8) glow(g, point.x, point.y, 18, effect.color, fade * 0.15);
      }
    }
    return active;
  }

  private addRoom(cell: Cell, kind: number) {
    const art = venues[kind];
    const point = iso(cell.x, cell.y);
    const image = this.add.image(point.x, point.y, art.key);
    return image.setOrigin(0.5, art.anchorY).setScale(art.tileWidth / image.width);
  }

  private prepareInteriorSprites() {
    for (const [name, { atlas, crop: [left, top, width, height] }] of Object.entries(interiorFrames)) {
      const key = `interior-sprite-${name}`;
      const sourceKey = `interior-${atlas}`;
      if (this.textures.exists(key) || !this.textures.exists(sourceKey)) {
        continue;
      }
      const source = this.textures.get(sourceKey).getSourceImage();
      if (!(source instanceof HTMLImageElement)) {
        continue;
      }
      const factor = 192 / width;
      const texture = this.textures.createCanvas(key, 192, Math.ceil(height * factor));
      if (texture) {
        const context = texture.getContext();
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = 'high';
        context.drawImage(source, left, top, width, height, 0, 0, texture.width, texture.height);
        texture.refresh().setFilter(Phaser.Textures.FilterMode.LINEAR);
        const cuts = interiorLayerCuts[name];
        if (!cuts) continue;
        for (let layer = 0; layer < 3; layer++) {
          const part = this.textures.createCanvas(`${key}-${layer}`, texture.width, texture.height);
          if (!part) continue;
          const pixels = context.getImageData(0, 0, texture.width, texture.height);
          for (let y = 0; y < texture.height; y++) {
            for (let x = 0; x < texture.width; x++) {
              const atlasX = left + (x + 0.5) * width / texture.width;
              const atlasY = top + (y + 0.5) * height / texture.height;
              if (interiorLayerAt(cuts, atlasX, atlasY) !== layer) {
                pixels.data[(y * texture.width + x) * 4 + 3] = 0;
              }
            }
          }
          part.getContext().putImageData(pixels, 0, 0);
          part.refresh().setFilter(Phaser.Textures.FilterMode.NEAREST);
        }
      }
    }
  }

  private addInteriorSprite(name: Furniture, room: Cell, footprint: Footprint, rotated = false, id?: string) {
    const key = `interior-sprite-${name}`;
    if (!this.textures.exists(key)) {
      return null;
    }
    const booth = name === 'booth' ? boothPlacement(room, footprint, rotated) : undefined;
    const fit = booth ?? interiorSpritePlacement(interiorFrames[name], room, footprint, rotated);
    const create = (texture: string) => this.add.image(fit.point.x, fit.point.y, texture)
      .setOrigin(fit.originX, fit.originY).setDisplaySize(fit.width, fit.height).setFlipX(rotated);
    const layered = id !== undefined && this.textures.exists(`${key}-2`);
    const sprite = create(layered ? `${key}-0` : key);
    const overlays = layered ? [create(`${key}-1`), create(`${key}-2`)] : [];
    if (layered) {
      this.layeredFurniture.set(`${room.x}:${room.y}:${id}`, {
        base: sprite, overlays, booth: booth?.booth,
        worker: name === 'counter' ? fit.projectPixel([335, 1002]) : undefined
      });
      sprite.once('destroy', () => overlays.forEach(part => part.destroy()));
    }
    this.roomAnchors.lineStyle(1, 0xffc475, 0.95).strokePoints(footprintCorners(room, footprint), true);
    this.roomAnchors.fillStyle(0xff84cb, 1);
    for (const { x, y } of fit.feet) {
      this.roomAnchors.fillCircle(x, y, 1.5);
    }
    this.scenery.push({ object: sprite, bounds: groundBounds(room, fit.ground) });
    return { sprite, overlays };
  }

  private artLayer(group: Phaser.GameObjects.Container) {
    const base = this.add.graphics();
    group.add(base);
    const material: MaterialLayer = (graphics, material, face, opacity) => {
      const texture = materialImage(this, material, face, opacity);
      if (!texture) {
        return graphics;
      }
      const next = this.add.graphics();
      group.add([texture, next]);
      return next;
    };
    return { base, material };
  }

  private prepareVisitorSprites() {
    for (const motion of visitorMotions) {
      const sourceKey = `visitor-atlas-${motion}`;
      if (!this.textures.exists(sourceKey)) {
        continue;
      }
      const source = this.textures.get(sourceKey).getSourceImage();
      if (!(source instanceof HTMLImageElement)) {
        continue;
      }
      visitorAtlases[motion].frames.forEach((frames, style) => {
        const key = visitorAnimation(motion, style);
        const animationFrames = frames.flatMap(([left, top, width, height], step) => {
          const frameKey = visitorKey(motion, style, step);
          if (!this.textures.exists(frameKey)) {
            const texture = this.textures.createCanvas(frameKey, Math.round(width * 60 / height), 60);
            if (!texture) {
              return [];
            }
            const context = texture.getContext();
            context.imageSmoothingQuality = 'high';
            context.drawImage(source, left, top, width, height, 0, 0, texture.width, texture.height);
            texture.refresh().setFilter(Phaser.Textures.FilterMode.LINEAR);
          }
          return [{ key: frameKey, duration: motion === 'idle' && step === 0 ? 760 : 0 }];
        });
        if (animationFrames.length && !this.anims.exists(key)) {
          this.anims.create({
            key, frames: animationFrames, frameRate: 1000 / (motion === 'walk' ? 195 : 120), repeat: -1
          });
        }
      });
    }
    for (const [style, frames] of visitorAtlases.idle.frames.entries()) {
      if (!this.textures.exists(visitorKey('idle', style, 0))) continue;
      for (const motion of interactionMotions) {
        const key = visitorAnimation(motion, style);
        if (this.anims.exists(key)) continue;
        const animationFrames = (motion === 'sit' ? [0] : [0, 1]).flatMap(step => {
          const idle = this.textures.get(visitorKey('idle', style, step % frames.length)).getSourceImage();
          if (!(idle instanceof HTMLCanvasElement)) return [];
          const frameKey = visitorKey(motion, style, step);
          const texture = this.textures.createCanvas(frameKey, idle.width + 4, 60);
          if (!texture) return [];
          const context = texture.getContext();
          context.imageSmoothingEnabled = false;
          context.translate(2, 0);
          drawInteractionFrame(context, idle, idle.width, motion, style, step);
          texture.refresh().setFilter(Phaser.Textures.FilterMode.NEAREST);
          return [{ key: frameKey }];
        });
        if (animationFrames.length) {
          this.anims.create({ key, frames: animationFrames, frameRate: motion === 'work' ? 4 : 2, repeat: motion === 'sit' ? 0 : -1 });
        }
      }
    }
  }

  private displayedGenerator?: Generator;

  private renderShops(shops: Shop[], land: Cell[], corridors: Cell[], roomDoors?: RoomDoor[], roomWalls?: WallOverrides, generator?: Generator) {
    let width = 7, depth = 7;
    for (const cell of land) {
      width = Math.max(width, cell.x + 2);
      depth = Math.max(depth, cell.y + 2);
    }
    this.platform.clear();
    drawPlatform(this.platform, width, depth);
    this.furnitureHits.clear();
    this.layeredFurniture.clear();
    this.shopLights.clear();
    this.roomFloors.clear();
    this.floorMaterials.removeAll(true);
    this.landFloor.clear();
    this.roomAnchors.clear();
    this.entryFrame.clear();
    this.entryOpen = undefined;
    const state = this.getSession();
    this.visitorLayout = this.towerFloor !== null && this.towerFloor > 0 ? null
      : (!this.preview.current && state.floor === 0 ? state.shift : null)
        ?? campaignVisitorPlan({ shops, corridors, roomDoors, roomWalls }, this.towerFloor === 0 ? towerGroundEntry : undefined);
    for (const { object } of this.scenery) {
      if (object !== this.entryFrame) {
        object.destroy();
      }
    }
    this.scenery = [];
    // The flat interior decals are outside the volume sorting.
    for (const { image } of this.shopSprites) {
      if (image instanceof Phaser.GameObjects.Container) {
        image.destroy();
      }
    }
    if (this.visitorLayout) {
      const { at: { x, y }, direction: [dx] } = this.visitorLayout.entry;
      const [halfWidth, halfDepth] = dx ? [0.05, 0.2] : [0.2, 0.05];
      this.scenery.push({ object: this.entryFrame, bounds: {
        minX: x - halfWidth, minY: y - halfDepth, maxX: x + halfWidth, maxY: y + halfDepth
      } });
    }
    const groups = groupRooms(shops);
    const neighbors = [...shops, ...corridors];
    const edges = roomEdges({ shops, corridors, roomDoors, roomWalls });
    const streetEntry = this.preview.current || state.floor === 0 ? this.visitorLayout?.entry : undefined;
    if (streetEntry) {
      const { at, outside, direction: [dx, dy] } = streetEntry;
      const inside = { x: Math.round(at.x - dx * 0.1), y: Math.round(at.y - dy * 0.1) };
      const edge = edges.get(roomEdgeKey(inside, { x: Math.round(outside.x), y: Math.round(outside.y) }));
      if (edge?.exterior) {
        const center = (dx ? at.y - edge.anchor.y + 0.5 : at.x - edge.anchor.x + 0.5) * floorCells;
        edge.opening = { start: center - 0.92, end: center + 0.92 };
      }
    }
    const edgesByOwner = new Map<Cell, RoomEdge[]>();
    for (const edge of edges.values()) {
      if (edge.open) continue;
      const owned = edgesByOwner.get(edge.owner) ?? [];
      owned.push(edge);
      edgesByOwner.set(edge.owner, owned);
    }
    const addWall = (edge: RoomEdge) => {
      const wall = this.add.container();
      const { base, material } = this.artLayer(wall);
      drawRoomWall(base, edge, material);
      drawWallAnchors(this.roomAnchors, edge);
      const footprint: Footprint = edge.axis === 'x' ? [0, 0, floorCells, 0] : [0, 0, 0, floorCells];
      this.scenery.push({ object: wall, bounds: groundBounds(edge.anchor, footprint) });
      return wall;
    };
    for (const cell of this.towerFloor === null ? land : emptyCells) {
      polygon(this.landFloor, top(cell.x - 0.495, cell.y - 0.495, 0.99, 0.99, 1), 0x536477);
      polygon(this.landFloor, top(cell.x - 0.472, cell.y - 0.472, 0.944, 0.944, 2), 0x313d4d);
    }
    if (generator) {
      const { x, y, level } = generator;
      const art = this.add.graphics();
      const colors = [0x807d72, 0x484b50, 0x34383e] as const;
      const signal = level === 1 ? 0xf6c776 : level === 2 ? 0x74efd0 : 0x9bb7ff;
      box(art, x - 0.48, y - 0.48, 0.96, 0.96, 0, floorHeight, colors);
      box(art, x - 0.48, y - 0.48, 0.96, 0.1, floorHeight, 35, colors);
      box(art, x - 0.48, y - 0.38, 0.1, 0.86, floorHeight, 35, colors);
      box(art, x - 0.31, y - 0.23, 0.62, 0.5, floorHeight, 26 + Math.min(level, 4) * 3, colors);
      for (let i = 0; i < Math.min(level, 5); i++) {
        const light = iso(x - 0.24 + i * 0.12, y + 0.275, 23);
        glow(art, light.x, light.y, 6, signal, 0.6);
        art.fillStyle(signal).fillCircle(light.x, light.y, 1.6);
      }
      const panel = iso(x + 0.17, y + 0.275, 19);
      const badge = this.add.text(panel.x, panel.y, String(level), {
        fontFamily: 'monospace', fontSize: '8px', color: '#ffffff', backgroundColor: '#222832'
      }).setOrigin(0.5);
      const room = this.add.container(0, 0, [art, badge]);
      this.scenery.push({ object: room, bounds: groundBounds(generator, [0, 0, floorCells, floorCells]) });
      drawRoomAnchors(this.roomAnchors, generator);
    }
    for (const cell of corridors) {
      (edgesByOwner.get(cell) ?? []).forEach(addWall);
      drawCorridor(this.roomFloors, cell, neighbors);
      const finish = materialImage(this, 'corridorStone', corridorMaterial(cell), 0.26);
      if (finish) {
        this.floorMaterials.add(finish);
      }
      const { bench, planter } = corridorFurniture(cell, neighbors);
      if (bench) {
        const detail = this.add.graphics();
        drawCorridorBench(detail, cell, bench.bench, bench.lip);
        this.scenery.push({ object: detail, bounds: groundBounds(cell, bench.bench) });
      }
      this.addInteriorSprite('planter', cell, planter);
    }
    const ordered = [...shops].sort((a, b) => a.x + a.y - b.x - b.y);
    const cutaways = new Set(shops.filter(shop => land.some(cell => sameCell(cell, shop))));
    for (const group of groups) {
      if (group.length > 1) {
        group.forEach(shop => cutaways.add(shop));
      }
    }
    const floors = ordered.filter(shop => cutaways.has(shop));
    for (const shop of floors) {
      drawRoomFloor(this.roomFloors, shop, [...floors, ...corridors]);
      const { material, face } = floorMaterial(shop);
      const floor = materialImage(this, material, face, 0.68);
      if (floor) {
        this.floorMaterials.add(floor);
      }
    }
    this.shopSprites = ordered.map(shop => {
      const point = iso(shop.x, shop.y);
      const group = groups.find(rooms => rooms.includes(shop)) ?? [shop];
      const image = cutaways.has(shop) ? this.add.container() : this.addRoom(shop, shop.kind);
      const parts: ScenePart[] = [image];
      const walls: Phaser.GameObjects.Container[] = [];
      if (image instanceof Phaser.GameObjects.Container) {
        walls.push(...(edgesByOwner.get(shop) ?? []).map(addWall));
        parts.push(...walls);
        image.setDepth(97);
        const { base, material } = this.artLayer(image);
        drawRoomInterior(base, shop, group, material, (name, room, footprint, rotated) => {
          if (shop.bare && name !== 'counter') return base;
          const id = name === 'counter' ? 'counter' : furnitureId(name, footprint);
          const placement = name !== 'counter' ? shop.furniture?.[id] : undefined;
          if (placement === null) {
            return base;
          }
          const actual = placement ? placedFootprint(footprint, placement) : footprint;
          const art = this.addInteriorSprite(name, room, actual, placement?.rotated ?? rotated, id);
          if (!art) {
            return null;
          }
          this.furnitureHits.set(art.sprite, { shop, id, name, footprint: actual });
          parts.push(art.sprite, ...art.overlays);
          return base;
        });
        for (const [id, { name, base, placement }] of Object.entries(shop.transferredFurniture ?? {})) {
          const footprint = placedFootprint(base, placement);
          const art = this.addInteriorSprite(name, shop, footprint, placement.rotated, id);
          if (art) {
            this.furnitureHits.set(art.sprite, { shop, id, name, footprint });
            parts.push(art.sprite, ...art.overlays);
          }
        }
        drawRoomAnchors(this.roomAnchors, shop);
      } else {
        glow(this.shopLights, point.x, point.y + 6, 70, catalog[shop.kind].color, 0.11);
        this.scenery.push({ object: image, bounds: groundBounds(shop, [0, 0, floorCells, floorCells]) });
      }
      return { shop, image, parts, walls };
    });
    for (const visit of this.visitorLayout?.visits ?? []) {
      this.roomAnchors.lineStyle(0.65, 0x79dfef, 0.42)
        .strokePoints(visit.path.map(({ x, y }) => iso(x, y, floorHeight)));
    }
    for (const group of groupRooms(shops)) {
      const counter = group[0].kind === 0 ? groupCounter(group) : undefined;
      group.forEach((shop, rank) => {
        const slots = roomFurniture(shop, rank).flatMap(item => item.slots);
        if (counter?.shop === shop) slots.push(...counterSlots(counter.placement));
        for (const slot of slots) {
          const approach = roomPoint(shop, slot.approach.x, slot.approach.y);
          const anchor = roomPoint(shop, slot.anchor.x, slot.anchor.y);
          this.roomAnchors.lineStyle(1, 0xffc475, 0.85).strokeLineShape(new Phaser.Geom.Line(approach.x, approach.y, anchor.x, anchor.y));
          this.roomAnchors.fillStyle(slot.role === 'worker' ? 0xffc475 : 0x79dfef, 1).fillCircle(approach.x, approach.y, 2.2);
          this.roomAnchors.lineStyle(1, 0xff84cb, 1).strokeCircle(anchor.x, anchor.y, 2.8);
        }
      });
    }
    this.drawFurniturePreview();
    this.scenery = orderByOcclusion(this.scenery);
    this.scenery.forEach(({ object }, index) => object.setDepth(sceneryDepth + 2 * index));
    for (const { base, overlays } of this.layeredFurniture.values()) {
      overlays.forEach((part, index) => part.setDepth(base.depth + (index + 1) / 2));
    }
    this.previewVisitors.forEach(visitor => {
      this.tweens.killTweensOf(visitor.actor);
      visitor.actor.destroy();
    });
    this.previewVisitors = [];
    if (!this.preview.current && state.sandbox && state.floor === 0) {
      const kitchen = groups.find(group => group[0].kind === 0);
      if (kitchen) {
        const { shop, placement } = groupCounter(kitchen);
        const worker = counterSlots(placement).find(slot => slot.role === 'worker')!;
        const slot = { ...worker, id: `${shop.x}:${shop.y}:${worker.id}` };
        const visual = this.addVisitor(this.interactionPoint(shop, slot), 0);
        this.occupyFurniture(visual, 0, { shop, slot });
        this.previewVisitors.push(visual);
      }
    }
    if (this.preview.current && this.visitorLayout) {
      const visits = this.visitorLayout.visits;
      const ramen = groupRooms(shops).filter(group => group[0].kind === 0);
      const samples: NonNullable<VisitorVisual['occupied']>[] = [];
      if (this.towerFloor === null) {
        for (const group of ramen) {
          const booths = group.flatMap((room, rank) => roomFurniture(room, rank)
            .filter(item => item.name === 'booth')
            .flatMap(item => item.slots.map(slot => ({
              shop: room, slot: { ...slot, id: `${room.x}:${room.y}:${slot.id}` }
            }))));
          const edgeBooth = booths.at(-1);
          if (edgeBooth) samples.push(edgeBooth);
        }
      }
      for (const [index, sample] of samples.entries()) {
        const { shop, slot } = sample;
        const style = index % people.length;
        const visual = this.addVisitor(this.interactionPoint(shop, slot), style);
        this.occupyFurniture(visual, style, sample);
        if (slot.pose === 'seated') {
          visual.motion = 'eat';
          this.servePlate(visual, shop, slot);
          this.poseVisitor(visual, style, 0);
        }
        this.previewVisitors.push(visual);
      }
      const vacant = visits.filter(visit => !samples.some(sample => sample.slot.id === visit.slot.id));
      const first = chooseVisit(vacant, new Set(), 0);
      const second = first && chooseVisit(vacant, new Set([first.id]), 1);
      [first, second].forEach((visit, style) => {
        if (visit) {
          const points = visit.path.map(point => iso(point.x, point.y, floorHeight));
          const actor = this.addVisitor(points[0], style);
          this.previewVisitors.push(actor);
          this.walkVisitor(actor, style, [...points, ...points.slice(0, -1).reverse()], undefined, -1, style * 860);
        }
      });
    }
  }

  private clickedFurniture(point: Point) {
    let hit;
    let hitImage: Phaser.GameObjects.Image | undefined;
    let depth = -Infinity;
    for (const [image, furniture] of this.furnitureHits) {
      if (!image.visible || image.alpha < 0.25 || image.depth < depth || !image.getBounds().contains(point.x, point.y)) {
        continue;
      }
      const localX = Math.floor((point.x - image.x) / image.scaleX + image.displayOriginX);
      const y = Math.floor((point.y - image.y) / image.scaleY + image.displayOriginY);
      const x = image.flipX ? image.width - 1 - localX : localX;
      if (this.textures.getPixelAlpha(x, y, `interior-sprite-${furniture.name}`) > 45) {
        hit = furniture;
        hitImage = image;
        depth = image.depth;
      }
    }
    const canvas = hit && this.textures.get(`interior-sprite-${hit.name}`).getSourceImage();
    return hit && hitImage && canvas instanceof HTMLCanvasElement
      ? { ...hit, image: canvas.toDataURL(), flipped: hitImage.flipX } : undefined;
  }

  private clickedShop(point: Point) {
    for (let i = this.shopSprites.length - 1; i >= 0; i--) {
      const { shop, image } = this.shopSprites[i];
      if (image instanceof Phaser.GameObjects.Container) {
        if (sameCell(shop, cellAt(point)) || sameCell(shop, cellAt({ ...point, y: point.y + 13 }))) {
          return shop;
        }
        continue;
      }
      const x = Math.floor((point.x - image.x) / image.scaleX + image.displayOriginX);
      const y = Math.floor((point.y - image.y) / image.scaleY + image.displayOriginY);
      if (this.textures.getPixelAlpha(x, y, image.texture.key) > 45) {
        return shop;
      }
    }
    return undefined;
  }

  private drawAtmosphere(time: number, corridors: Cell[]) {
    if (corridors === this.atmosphereCorridors && time - this.lastAtmosphereFrame < 1000 / 30 - 1) {
      return;
    }
    this.atmosphereCorridors = corridors;
    this.lastAtmosphereFrame = time;
    this.atmosphere.clear();
    for (const cell of corridors) {
      const marker = roomPoint(cell, 3.795, 1.205, 0.02);
      const pulse = (Math.sin(time / 650 + cell.x * 0.72 + cell.y * 0.53) + 1) / 2;
      this.atmosphere.fillStyle(0x82ead4, 0.09 + pulse * 0.15).fillEllipse(marker.x, marker.y, 6, 3);
    }
    this.rain.clear();
    for (let i = 0; i < this.rainCount; i++) {
      const x = ((i * 197 + time * 0.043) % (sceneWidth + 540)) - 270;
      const y = ((i * 139 + time * (0.18 + i % 4 * 0.025)) % (sceneHeight + 410)) - 205;
      const length = 5 + i % 9;
      this.rain.lineStyle(1, i % 5 ? 0x9dbee0 : 0x7bdfdc, 0.09 + i % 5 * 0.025);
      this.rain.lineBetween(x, y, x + 2, y + length);
    }
  }

  private drawPlacementGuides(game: Game, land: Cell[], order: SceneSession['order'], entrance?: Cell) {
    const preview = this.preview.current;
    const focusedRoom = this.focusedRoom;
    const previous = this.placementGuides;
    if (previous?.game === game && previous.land === land && previous.order === order
      && previous.entrance === entrance && previous.focusedRoom === focusedRoom && previous.preview === preview) {
      return;
    }
    this.placementGuides = { game, land, order, entrance, focusedRoom, preview };
    this.grid.clear();
    if (focusedRoom) drawCellOutline(this.grid, focusedRoom.x, focusedRoom.y, 0x78d8c6, 1);
    if (preview) return;

    const spec = placementSpec(game, order);
    for (const slot of order?.type === 'expand' ? expansionLots(game) : land) {
      const available = order ? canPlace(game, order, slot, entrance)
        : (!entrance || !sameCell(entrance, slot)) && canOpenRoom(game, slot);
      if (available) {
        drawCellOutline(this.grid, slot.x, slot.y, spec?.color ?? 0x829cac, order ? 0.52 : 0.28);
      }
    }
  }

  update(time: number, delta: number) {
    const { game: saved, floor: currentFloor, running, shift, reservedEntrance, order, sandbox } = this.getSession();
    if (this.viewedFloor?.saved !== saved || this.viewedFloor.floor !== currentFloor) {
      this.viewedFloor = { saved, floor: currentFloor, game: gameOnFloor(saved, currentFloor) };
    }
    const { game } = this.viewedFloor;
    const floor = this.towerFloor === null ? null : towerPreviewFloors[this.towerFloor];
    const shops = floor?.shops ?? (this.preview.current ? previewShops : game.shops);
    const land = floor ? towerPreviewLand : this.preview.current ? previewLand : landFor(game);
    const corridors = floor?.corridors ?? (this.preview.current ? previewCorridors : game.corridors ?? emptyCells);
    const generator = this.preview.current ? undefined : game.generator;
    const roomDoors = this.preview.current ? undefined : game.roomDoors;
    const roomWalls = this.preview.current ? undefined : game.roomWalls;
    if (!this.preview.current && (currentFloor !== this.displayedCampaignFloor
      || (currentFloor > 0 && saved !== this.displayedTowerGame))) {
      this.drawCampaignTower(saved, currentFloor);
      if (currentFloor !== this.displayedCampaignFloor) {
        this.displayedCampaignFloor = currentFloor;
        this.resetZoom();
      }
      this.displayedTowerGame = saved;
    }
    const camera = this.cameras.main;
    const ease = 1 - Math.exp(-delta / 85);
    camera.setZoom(Phaser.Math.Linear(camera.zoom, this.targetZoom, ease));
    camera.centerOn(
      Phaser.Math.Linear(camera.scrollX + camera.width / 2, this.focusX, ease),
      Phaser.Math.Linear(camera.scrollY + camera.height / 2, this.focusY, ease)
    );

    this.cursor.clear();
    const activeOrder = this.preview.current ? null : order;
    const entrance = currentFloor === 0 ? reservedEntrance : undefined;
    const spec = placementSpec(game, activeOrder);
    const planned = activeOrder?.destination ?? null;
    if (generator !== this.displayedGenerator || shops !== this.displayedShops || land !== this.displayedLand || corridors !== this.displayedCorridors || planned !== this.displayedPlacement || shift !== this.displayedShift || roomDoors !== this.displayedDoors || roomWalls !== this.displayedWalls) {
      if (shift !== this.displayedShift) {
        for (const [sequence, ticket] of this.visitors) {
          if (!shift?.visits.some(visit => sameVisitRoute(ticket.visit, visit))) {
            this.visitors.delete(sequence);
            this.reservations.release(sequence);
            this.tweens.killTweensOf(ticket.actor);
            if (ticket.label) this.removeLabel(ticket.label);
            ticket.prop?.destroy();
            const nextVisit = shift?.visits.find(visit => visit.slot.id === ticket.visit.slot.id);
            const safe = nextVisit?.path.at(-1) ?? shift?.entry.outside ?? this.displayedShift?.entry.outside;
            if (safe && ticket.actor.visible) {
              const point = iso(safe.x, safe.y, floorHeight);
              ticket.actor.setPosition(point.x, point.y);
              const body = ticket.actor.getAt<Phaser.GameObjects.Sprite>(1);
              if (body instanceof Phaser.GameObjects.Sprite) {
                body.stop().setY(0).setTexture(visitorKey('idle', ticket.style, 0));
              }
              this.tweens.add({ targets: ticket.actor, alpha: 0, duration: 160, onComplete: () => ticket.actor.destroy() });
            } else {
              ticket.actor.destroy();
            }
          }
        }
      }
      this.displayedShift = shift;
      this.displayedShops = shops;
      this.displayedLand = land;
      this.displayedGenerator = generator;
      this.displayedCorridors = corridors;
      this.displayedDoors = roomDoors;
      this.displayedWalls = roomWalls;
      this.displayedPlacement = planned;
      if (activeOrder && planned) {
        const next = projectPlacement(game, activeOrder, planned);
        this.renderShops(next.shops, landFor(next), next.corridors ?? emptyCells, next.roomDoors, next.roomWalls, next.generator);
      } else {
        this.renderShops(shops, land, corridors, roomDoors, roomWalls, generator);
      }
    }
    this.drawPlacementGuides(game, land, activeOrder, entrance);
    const moving = activeOrder?.type === 'move' ? activeOrder.from : null;
    const construction = this.drawConstruction(time, currentFloor, sandbox);
    for (const { shop, parts, walls } of this.shopSprites) {
      const alpha = moving?.x === shop.x && moving.y === shop.y ? 0.42 : 1;
      const effect = construction.find(item => item.room && sameCell(item.room, shop));
      const progress = effect ? (time - effect.started) / effect.duration : 1;
      const wallReveal = Phaser.Math.Clamp(progress / interiorWorkStart, 0, 1);
      const furnishingReveal = Phaser.Math.Clamp((progress - interiorWorkEnd) / 0.12, 0, 1);
      parts.forEach(part => part.setAlpha(alpha * furnishingReveal));
      for (const wall of walls) {
        wall.setAlpha(alpha * wallReveal).setY(15 * (1 - wallReveal));
      }
    }
    if (activeOrder && spec && !this.drag?.moved) {
      const pointer = this.input.activePointer;
      const { x, y } = cellAt(camera.getWorldPoint(pointer.x, pointer.y));
      if (canPlace(game, activeOrder, { x, y }, entrance)) {
        drawCellOutline(this.cursor, x, y, spec.color, 0.72);
      }
    }
    if (planned && activeOrder && spec) {
      const tint = canPlace(game, activeOrder, planned, entrance) ? spec.color : 0xd57386;
      drawCellOutline(this.cursor, planned.x, planned.y, tint, 1);
    }
    this.drawWallTool(game);
    this.drawAtmosphere(time, corridors);
    const entryOpen = this.preview.current || running;
    if (this.visitorLayout && (this.preview.current || currentFloor === 0) && this.entryOpen !== entryOpen) {
      this.entryOpen = entryOpen;
      this.entryFrame.clear();
      drawEntry(this.entryFrame, this.visitorLayout.entry, entryOpen);
    }
    if (!this.preview.current) {
      this.updateVisits(time, saved, shift);
      for (const { actor, prop } of this.visitors.values()) {
        actor.setVisible(currentFloor === 0);
        prop?.setVisible(currentFloor === 0);
      }
    }
  }

  private updateVisits(time: number, game: Game, shift: ReturnType<typeof visitorPlan>) {
    if (!shift) {
      this.arrivalAt = 0;
      return;
    }
    const active = [...this.visitors.values()];
    if (!game.traffic && !active.length) {
      this.getSession().run(false);
      return;
    }
    const pending = active.filter(visitor => !visitor.paid).length;
    if (active.length >= 6 || game.traffic <= pending || time < this.arrivalAt) {
      return;
    }
    const available = shift.visits.filter(visit => !this.reservations.occupied(visit.slot.id));
    const occupied = new Set(active.map(visitor => visitor.visit.id));
    const sample = this.getSession().sandbox && available.find(visit =>
      visit.slot.id.includes(`:${demoBooth}:`) && !occupied.has(visit.id));
    const visit = sample || chooseVisit(available, occupied, this.visitorSequence);
    if (visit) {
      const sequence = this.visitorSequence++;
      this.arrivalAt = time + 470 + (sequence % 3) * 90;
      this.startVisit(visit, sequence);
    }
  }

  private addVisitor(point: Point, style: number): VisitorVisual {
    const actor = this.add.container(point.x, point.y);
    const key = visitorKey('walk', style, 0);
    const body = this.textures.exists(key) ? this.add.sprite(0, 0, key).setScale(14 / 60) : this.add.graphics();
    if (body instanceof Phaser.GameObjects.Sprite) {
      actor.add(this.add.ellipse(0, 0, 7, 3, 0x081119, 0.55));
    }
    actor.add(body);
    const visual = { actor, body };
    this.poseVisitor(visual, style, 0);
    return visual;
  }

  private poseVisitor(visual: VisitorVisual, style: number, time: number, direction = 0) {
    const { actor, body, occupied, prop, motion } = visual;
    const { x, y } = groundAt({ x: actor.x, y: actor.y + floorHeight });
    const bounds = { minX: x, maxX: x, minY: y, maxY: y };
    let behind = -1;
    let ahead = this.scenery.length;
    this.scenery.forEach((item, index) => {
      const order = occlusion(item.bounds, bounds);
      if (order < 0) {
        behind = index;
      } else if (order > 0) {
        ahead = Math.min(ahead, index);
      }
    });
    const position = Math.min(behind + 1, ahead);
    const furniture = occupied && this.furnitureForSlot(occupied.slot);
    const nearSeat = occupied && this.isNearDemoSeat(occupied.slot);
    actor.setDepth(furniture && occupied
      ? furniture.base.depth + (nearSeat ? 0.75 : occupiedLayer(occupied.slot, Boolean(furniture.booth)))
      : sceneryDepth + 2 * position - 1 + Phaser.Math.Clamp(actor.y / 2000, -0.45, 0.45));
    prop?.setDepth(furniture ? furniture.base.depth + 0.6 : actor.depth + 0.1);
    if (body instanceof Phaser.GameObjects.Sprite) {
      const key = visitorAnimation(direction ? 'walk' : motion ?? 'idle', style);
      if (body.anims.currentAnim?.key !== key && this.anims.exists(key)) {
        body.play(key).setOrigin(0.5, 0.985);
      }
      body.setY(motion === 'sit' || motion === 'eat' ? (body.displayOriginY - seatedSpriteHip) * body.scaleY : 0);
      if (furniture?.booth) {
        const { cushion, tabletop, nearCushion, nearTabletop } = furniture.booth;
        body.setFlipX(nearSeat ? nearTabletop.x < nearCushion.x : tabletop.x < cushion.x);
      }
      else if (occupied) body.setFlipX(occupied.slot.facing.x < occupied.slot.facing.y);
      else if (direction) body.setFlipX(direction < 0);

    } else {
      body.clear();
      drawPerson(body, 0, 0, people[style], time);
    }
  }

  private walkVisitor(visitor: VisitorVisual, style: number, points: Point[], onComplete?: () => void, loop = 0, delay = 0) {
    this.tweens.chain({
      targets: visitor.actor,
      delay,
      loop,
      tweens: points.slice(1).map((point, index) => {
        const from = points[index];
        const direction = point.x - from.x;
        return {
          ...point,
          duration: Math.max(95, Math.hypot(direction, point.y - from.y) * 16),
          onUpdate: () => this.poseVisitor(visitor, style, this.time.now, direction)
        };
      }),
      onComplete
    });
  }

  private furnitureForSlot(slot: InteractionSlot) {
    return this.layeredFurniture.get(slot.id.replace(/:(visitor|worker):\d+$/, ''));
  }

  private isNearDemoSeat(slot: InteractionSlot) {
    return slot.id.endsWith(`:${demoBooth}:visitor:1`);
  }

  private interactionPoint(shop: Shop, slot: InteractionSlot) {
    const furniture = this.furnitureForSlot(slot);
    const seat = this.isNearDemoSeat(slot) ? furniture?.booth?.nearCushion : furniture?.booth?.cushion;
    return (slot.role === 'worker' ? furniture?.worker : seat)
      ?? roomPoint(shop, slot.anchor.x, slot.anchor.y, slot.pose === 'seated' ? 0.65 : 0);
  }

  private occupyFurniture(visual: VisitorVisual, style: number, { shop, slot }: NonNullable<VisitorVisual['occupied']>) {
    visual.occupied = { shop, slot };
    visual.motion = slot.role === 'worker' ? 'work' : slot.pose === 'seated' ? 'sit' : 'idle';
    this.poseVisitor(visual, style, 0);
  }

  private servePlate(visual: VisitorVisual, shop: Shop, slot: InteractionSlot) {
    const booth = this.furnitureForSlot(slot)?.booth;
    const surface = (this.isNearDemoSeat(slot) ? booth?.nearTabletop : booth?.tabletop)
      ?? roomPoint(shop, slot.anchor.x + slot.facing.x * 0.55, slot.anchor.y + slot.facing.y * 0.55, 0.55);
    const plate = visual.prop = this.add.graphics();
    plate.fillStyle(0x281b1a, 0.9).fillEllipse(surface.x, surface.y + 0.6, 5, 2.8);
    plate.fillStyle(0xf5dfbe).fillEllipse(surface.x, surface.y, 4.7, 2.1);
    plate.fillStyle(0xb56331).fillEllipse(surface.x, surface.y, 2.5, 1.15);
    visual.actor.once('destroy', () => { if (plate.scene) plate.destroy(); });
    return plate;
  }

  private startVisit(visit: Visit, sequence: number) {
    if (!this.reservations.reserve(visit.slot.id, sequence)) return;
    const { shop, path, slot } = visit;
    const points = path.map(point => iso(point.x, point.y, floorHeight));
    if (slot.pose === 'seated') {
      points.push(this.interactionPoint(shop, slot));
    }
    const destination = points[points.length - 1];
    const style = Math.floor(sequence / 3 + sequence % 3) % visitorAtlases.walk.frames.length;
    const visual = this.addVisitor(points[0], style);
    const ticket: Visitor = { visit, style, paid: false, actor: visual.actor };
    this.visitors.set(sequence, ticket);
    this.walkVisitor(visual, style, points, () => {
      if (!this.visitors.has(sequence)) return;
      this.occupyFurniture(visual, style, { shop, slot });
      const seated = slot.pose === 'seated' && slot.action === 'eat';
      const demonstration = this.getSession().sandbox && slot.id.includes(`:${demoBooth}:`);
      const wait = seated ? (demonstration ? 620 : 190) : 0;
      const eat = () => {
        if (!this.visitors.has(sequence)) return;
        if (seated) {
          visual.motion = 'eat';
          ticket.prop = this.servePlate(visual, shop, slot);
          this.poseVisitor(visual, style, 0);
        }
        if (!demonstration) ticket.label = this.showActivity(destination, shop.kind);
      };
      if (wait) this.time.delayedCall(wait, eat);
      else eat();
      const duration = demonstration ? 3400 + wait : activities[shop.kind].duration;
      this.time.delayedCall(duration, () => {
        if (!this.visitors.has(sequence)) return;
        if (ticket.label) this.removeLabel(ticket.label);
        ticket.label = undefined;
        const revenue = this.getSession().completeVisit(shop, slot.equipment);
        if (revenue !== null) {
          ticket.paid = true;
          this.showRevenue(destination, revenue);
        }
        visual.prop?.destroy();
        ticket.prop = visual.prop = undefined;
        visual.occupied = undefined;
        visual.motion = undefined;
        this.walkVisitor(visual, style, [...points].reverse(), () => {
          visual.actor.destroy();
          this.visitors.delete(sequence);
          this.reservations.release(sequence);
        });
      });
    });
  }

  private showActivity(point: Point, kind: number) {
    const { mark, theme } = activities[kind];
    const element = document.createElement('div');
    element.classList.add(labelStyles['scene-label'], labelStyles['visitor-label'], theme);
    const icon = document.createElement('span');
    icon.className = labelStyles['visitor-label-icon'];
    element.append(icon, mark);
    return this.addLabel(element, { x: point.x, y: point.y - 15 });
  }

  private showRevenue(point: Point, amount: number) {
    const element = document.createElement('div');
    element.classList.add(labelStyles['scene-label'], labelStyles['revenue-label']);
    element.textContent = `+${amount} CR`;
    const label = this.addLabel(element, { x: point.x, y: point.y - 23 });
    this.tweens.add({
      targets: label, y: label.y - 16, alpha: 0, duration: 850,
      onComplete: () => this.removeLabel(label)
    });
  }

  private addLabel(element: HTMLElement, point: Point) {
    this.labelLayer.append(element);
    const label = { ...point, element, width: element.offsetWidth, height: element.offsetHeight, alpha: 1 };
    this.labels.add(label);
    return label;
  }

  private removeLabel(label: SceneLabel) {
    label.element.remove();
    this.labels.delete(label);
  }

  private positionLabels(camera: Phaser.Cameras.Scene2D.Camera) {
    if (!this.labels.size) {
      return;
    }
    // The tower camera only pans and zooms. Anchor the screen-space labels
    // using the camera's rendered top-left so they track the canvas exactly.
    const origin = camera.getWorldPoint(0, 0, this.labelOrigin);
    for (const { element, x, y, width, height, alpha } of this.labels) {
      const screenX = (x - origin.x) * camera.zoomX;
      const screenY = (y - origin.y) * camera.zoomY;
      element.style.left = `${Math.round(screenX - width / 2)}px`;
      element.style.top = `${Math.round(screenY - height - 4)}px`;
      element.style.opacity = String(!this.preview.current && this.displayedCampaignFloor > 0 ? 0 : alpha);
    }
  }
}
