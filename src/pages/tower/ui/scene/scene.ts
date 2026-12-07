import { hasStoryUnlock, projectStoryFurniturePurchase } from '../../../../features/story';
import { SimulationClock } from '../../model/simulation-clock';
import Phaser from 'phaser';
import { boothPlacement } from './booth-art';
import { drawCity } from './city-art';
import {
  canOpenRoom,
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
  doorway,
  floorCells,
  floorHeight,
  groupCounter,
  interiors,
  placedFootprint,
  roomFurniture,
  type Footprint,
  furnitureOffers,
  projectWallEdit,
  roomEdges,
  roomWallHeight,
  type RoomEdge,
  campaignVisitorPlan,
  projectCounterPlacement,
  projectFurniturePlacement,
  visitorPlan,
} from '../../../../entities/tower';
import { drawQuarterWalkways } from './room-art';
import { preloadRoomMaterials } from './room-materials';
import {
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
  top,
  towerFloorHeight,
  type Point,
  type TowerFixture
} from './scene-art';
import { canPlace, placementSpec, projectPlacement } from '../../model/placement';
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
import { interiorLayerAt, interiorLayerCuts } from './interior-layers';
import { visitorAtlases, visitorMotions } from './visitor-sprites';
import { drawEntry } from './entry-art';
import { FloorRenderer } from './floor-renderer';
import { FloorVisitors } from './floor-visitors';
import { TowerCamera } from './tower-camera';
import { bindTowerInput } from './tower-input';
import { emptyCells, interiorWorkEnd, interiorWorkStart, towerGroundEntry } from './scene-config';
import type { Construction, SceneSession, TowerTool } from './scene-types';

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
  private furniturePreview!: Phaser.GameObjects.Graphics;
  private furnitureGhost?: Phaser.GameObjects.Image;
  private furnitureGroup?: Shop[];
  private furnitureItem?: { id: string; name: Furniture; base: Footprint; source: Cell; purchase?: true };
  private furnitureTarget?: { room: Cell; column: number; row: number };
  private furnitureRotated = false;
  private interiorGridVisible = false;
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
  private visitorLayout: ReturnType<typeof visitorPlan> = null;

  private readonly simulationClock = new SimulationClock();

  private setSimulationTiming() {
    const speed = this.preview.current ? 1 : this.getSession().simulationSpeed;
    this.time.paused = speed === 0;
    this.time.timeScale = speed;
    this.tweens.timeScale = speed;
    this.anims.globalTimeScale = speed;
  }

  private floorVisitors!: FloorVisitors;
  private floorRenderer!: FloorRenderer;
  private cameraControls!: TowerCamera;
  private pointerControls!: ReturnType<typeof bindTowerInput>;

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
    this.cameraControls = new TowerCamera(camera, this.scale.gameSize, focusOnRooms => this.viewBounds(focusOnRooms));
    this.resetZoom();
    this.cameraControls.snapToTarget();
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
    this.construction = [];
    let viewportWidth = this.scale.gameSize.width;
    const resize = (size: Phaser.Structs.Size) => {
      camera.setSize(size.width, size.height);
      if (size.width !== viewportWidth) {
        viewportWidth = size.width;
        this.resetZoom();
      }
    };
    this.scale.on('resize', resize);
    this.events.once('shutdown', () => {
      this.scale.off('resize', resize);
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
    this.cursor = this.add.graphics().setDepth(95);
    this.floorRenderer = new FloorRenderer(this, this.platform, this.interiorGridVisible);
    this.floorVisitors = new FloorVisitors(this, this.floorRenderer, this.getSession, this.labelLayer,
      () => this.preview.current || this.displayedCampaignFloor === 0);
    this.furniturePreview = this.add.graphics().setDepth(751);
    this.atmosphere = this.add.graphics().setDepth(180);
    this.wallPreview = this.add.graphics().setDepth(754);
    this.rain = this.add.graphics().setDepth(1400);
    this.prepareInteriorSprites();
    this.floorVisitors.prepareSprites();
    if (import.meta.env.DEV) {
      this.events.on(Phaser.Scenes.Events.PRE_UPDATE, this.setSimulationTiming, this);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        this.events.off(Phaser.Scenes.Events.PRE_UPDATE, this.setSimulationTiming, this);
        this.anims.globalTimeScale = 1;
      });
    }
    // The scene uses the smaller canvas textures after extracting the atlas frames.
    for (const key of [
      ...Object.keys(interiorAtlases).map(atlas => `interior-${atlas}`),
      ...visitorMotions.map(motion => `visitor-atlas-${motion}`)
    ]) {
      if (this.textures.exists(key)) this.textures.remove(key);
    }

    this.pointerControls = bindTowerInput(this, this.cameraControls,
      (point, dragging) => this.pickFurnitureCell(point, dragging), point => this.selectAt(point));
    this.events.once('shutdown', this.pointerControls.dispose);
    this.events.once(Phaser.Scenes.Events.POST_UPDATE, () => {
      this.game.events.once(Phaser.Core.Events.POST_RENDER, this.onFirstFrame);
    });
  }

  private selectAt(point: Point) {
    if (this.furnitureGroup) return;
    if (this.towerFloor !== null && this.towerTool) {
      this.placeTowerFixture(cellAt({ x: point.x, y: point.y + floorHeight }));
      return;
    }
    if (this.wallTool && !this.preview.current) {
      this.pickWall(point);
      return;
    }
    const state = this.getSession();
    if (state.order && !this.preview.current) {
      state.planPlacement(cellAt(point));
      return;
    }
    const furniture = this.floorRenderer.clickedFurniture(point);
    if (furniture) {
      this.onInspectFurniture(furniture.shop, furniture.id, furniture.name, furniture.footprint, furniture.image, furniture.flipped);
      return;
    }
    const shop = this.floorRenderer.clickedShop(point);
    if (shop) this.onInspect(shop);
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

  zoomBy(amount: number) {
    this.cameraControls?.zoomBy(amount);
  }

  private thumbnails = new Map<string, string>();
  itemThumbnail(name: string) {
    const key = `interior-sprite-${name}`;
    if (!this.textures.exists(key)) return undefined;
    if (!this.thumbnails.has(key)) this.thumbnails.set(key, this.textures.getBase64(key));
    return this.thumbnails.get(key);
  }

  focusRoom(cell: Cell) {
    return this.cameraControls?.focusRoom(cell);
  }

  resetZoom(fullParcel = false) {
    const { order } = this.getSession();
    this.cameraControls?.reset(!fullParcel && !this.preview.current && order?.type !== 'expand');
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
    this.floorRenderer?.setInteriorGrid(visible);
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
    const target = this.floorRenderer.interiorAt(room);
    const placement = { column, row, rotated: this.furnitureRotated };
    const footprint = placedFootprint(item.base, placement);
    const quarter = this.displayedShops && { shops: this.displayedShops, corridors: this.displayedCorridors, roomDoors: this.displayedDoors, roomWalls: this.displayedWalls };
    const source = quarter?.shops.find(shop => sameCell(shop, item.source));
    const allowedRoom = target && this.furnitureGroup?.some(shop => sameCell(shop, room));
    const state = this.getSession();
    const currentGame = gameOnFloor(state.game, state.floor);
    let reason = allowedRoom ? 'Для этого положения нет доступного прохода.' : 'Выбери комнату того же типа.';
    const accessible = Boolean(allowedRoom && target && (item.purchase
      ? projectStoryFurniturePurchase(currentGame, target, item.name, placement)
      : quarter && source && this.visitorLayout && (item.name === 'counter'
        ? projectCounterPlacement(quarter, this.visitorLayout, target, placement)
        : projectFurniturePlacement(quarter, this.visitorLayout, source, item.id, placement, target, message => { reason = message; }))));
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

  private displayedGenerator?: Generator;
  private displayedRamenWorker = false;

  private renderShops(shops: Shop[], land: Cell[], corridors: Cell[], roomDoors?: RoomDoor[], roomWalls?: WallOverrides, generator?: Generator, showRamenWorker = false, previewCell?: Cell) {
    const state = this.getSession();
    this.visitorLayout = this.towerFloor !== null && this.towerFloor > 0 ? null
      : (!this.preview.current && state.floor === 0 ? state.shift : null)
        ?? campaignVisitorPlan({ shops, corridors, roomDoors, roomWalls }, this.towerFloor === 0 ? towerGroundEntry : undefined);
    this.floorRenderer.render({
      shops, land, corridors, roomDoors, roomWalls, generator, layout: this.visitorLayout, previewCell,
      showStreetEntry: this.preview.current || state.floor === 0, showLand: this.towerFloor === null
    });
    this.drawFurniturePreview();
    this.floorVisitors.renderPreview(shops, this.visitorLayout, this.preview.current,
      showRamenWorker, this.towerFloor === null);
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
    const focusedRoom = this.cameraControls.focusedRoom;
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
    const { game: saved, floor: currentFloor, running, shift, reservedEntrance, order, sandbox, simulationSpeed } = this.getSession();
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
    this.cameraControls.update(delta);

    this.cursor.clear();
    const activeOrder = this.preview.current ? null : order;
    const entrance = currentFloor === 0 ? reservedEntrance : undefined;
    const spec = placementSpec(game, activeOrder);
    const planned = activeOrder?.destination ?? null;
    const shiftChanged = this.floorVisitors.syncShift(shift);
    const showRamenWorker = currentFloor === 0
      && (sandbox || Boolean(saved.story && hasStoryUnlock(saved, 'open-ramen')));
    if (showRamenWorker !== this.displayedRamenWorker || generator !== this.displayedGenerator || shops !== this.displayedShops || land !== this.displayedLand || corridors !== this.displayedCorridors || planned !== this.displayedPlacement || shiftChanged || roomDoors !== this.displayedDoors || roomWalls !== this.displayedWalls) {
      this.displayedRamenWorker = showRamenWorker;
      this.displayedShops = shops;
      this.displayedLand = land;
      this.displayedGenerator = generator;
      this.displayedCorridors = corridors;
      this.displayedDoors = roomDoors;
      this.displayedWalls = roomWalls;
      this.displayedPlacement = planned;
      if (activeOrder && planned) {
        const next = projectPlacement(game, activeOrder, planned);
        const previewCell = activeOrder.type === 'build' || activeOrder.type === 'generator' || activeOrder.type === 'corridor'
          ? planned : undefined;
        this.renderShops(next.shops, landFor(next), next.corridors ?? emptyCells, next.roomDoors, next.roomWalls,
          next.generator, showRamenWorker, previewCell);
      } else {
        this.renderShops(shops, land, corridors, roomDoors, roomWalls, generator, showRamenWorker);
      }
    }
    this.drawPlacementGuides(game, land, activeOrder, entrance);
    const moving = activeOrder?.type === 'move' ? activeOrder.from : null;
    const construction = this.drawConstruction(time, currentFloor, sandbox);
    this.floorRenderer.updateRoomEffects(time, moving, construction);
    if (activeOrder && spec && !this.pointerControls.isPanning()) {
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
    if (this.visitorLayout && (this.preview.current || currentFloor === 0)) {
      this.floorRenderer.updateEntry(this.visitorLayout.entry, entryOpen);
    }
    if (!this.preview.current) {
      const elapsed = this.simulationClock.advance(delta, simulationSpeed);
      this.floorVisitors.update(elapsed, saved, shift, currentFloor === 0, simulationSpeed === 0);
    }
  }
}
