import Phaser from 'phaser';
import {
  catalog, corridorFurniture, counterSlots, floorCells, floorHeight, furnitureId, groupCounter, groupRooms,
  placedFootprint, roomEdges, roomEdgeKey, roomFurniture, sameCell,
  type Cell, type Entry, type Footprint, type InteractionSlot, type RoomEdge, type Shop
} from '../../../../entities/tower';
import { boothPlacement } from './booth-art';
import { drawEntry } from './entry-art';
import { interiorFrames, interiorSpritePlacement, type Furniture } from './interior-sprites';
import {
  corridorMaterial, drawCorridor, drawCorridorBench, drawRoomAnchors, drawRoomFloor,
  drawRoomInterior, drawRoomWall, drawWallAnchors, floorMaterial
} from './room-art';
import { materialImage, type MaterialLayer } from './room-materials';
import { footprintCorners, roomPoint } from './room-projection';
import { box, cellAt, drawPlatform, glow, iso, polygon, top, type Point } from './scene-art';
import { emptyCells, interiorWorkEnd, interiorWorkStart, sceneryDepth } from './scene-config';
import { groundBounds, orderByOcclusion } from './scene-depth';
import type { Construction, FloorRenderState, InteriorLayers, ScenePart, Scenery } from './scene-types';
import { venueArt } from '../venue-appearance';

const previewOpacity = 0.4;

export class FloorRenderer {
  private readonly shopLights: Phaser.GameObjects.Graphics;
  private readonly previewFloor: Phaser.GameObjects.Graphics;
  private readonly roomFloors: Phaser.GameObjects.Graphics;
  private readonly landFloor: Phaser.GameObjects.Graphics;
  private readonly floorMaterials: Phaser.GameObjects.Container;
  private readonly roomAnchors: Phaser.GameObjects.Graphics;
  private readonly entryFrame: Phaser.GameObjects.Graphics;
  private entryOpen?: boolean;
  private previewCell?: Cell;
  private readonly layeredFurniture = new Map<string, InteriorLayers>();
  private readonly furnitureHits = new Map<Phaser.GameObjects.Image, { shop: Shop; id: string; name: Furniture; footprint: Footprint }>();
  private shopSprites: {
    shop: Shop;
    image: Phaser.GameObjects.Image | Phaser.GameObjects.Container;
    parts: ScenePart[];
    walls: Phaser.GameObjects.Container[];
  }[] = [];
  private scenery: Scenery[] = [];

  constructor(private readonly scene: Phaser.Scene, private readonly platform: Phaser.GameObjects.Graphics, showGrid: boolean) {
    this.landFloor = scene.add.graphics().setDepth(3);
    this.shopLights = scene.add.graphics().setDepth(6);
    this.roomFloors = scene.add.graphics().setDepth(90);
    this.previewFloor = scene.add.graphics().setDepth(90).setAlpha(previewOpacity);
    this.floorMaterials = scene.add.container().setDepth(91);
    this.roomAnchors = scene.add.graphics().setDepth(750).setVisible(showGrid);
    this.entryFrame = scene.add.graphics();
  }

  getScenery(): readonly Scenery[] {
    return this.scenery;
  }

  furnitureForSlot(slot: InteractionSlot) {
    return this.layeredFurniture.get(slot.id.replace(/:(visitor|worker):\d+$/, ''));
  }

  interiorAt(cell: Cell) {
    const target = this.shopSprites.find(({ shop }) => sameCell(shop, cell));
    return target?.image instanceof Phaser.GameObjects.Container ? target.shop : undefined;
  }

  setInteriorGrid(visible: boolean) {
    this.roomAnchors.setVisible(visible);
  }

  updateEntry(entry: Entry, open: boolean) {
    if (this.entryOpen === open) return;
    this.entryOpen = open;
    this.entryFrame.clear();
    drawEntry(this.entryFrame, entry, open);
  }

  updateRoomEffects(time: number, moving: Cell | null, construction: Construction[]) {
    for (const { shop, parts, walls } of this.shopSprites) {
      const alpha = moving && sameCell(moving, shop) ? 0.42 : this.placementOpacity(shop);
      const effect = construction.find(item => item.room && sameCell(item.room, shop));
      const progress = effect ? (time - effect.started) / effect.duration : 1;
      const wallReveal = Phaser.Math.Clamp(progress / interiorWorkStart, 0, 1);
      const furnishingReveal = Phaser.Math.Clamp((progress - interiorWorkEnd) / 0.12, 0, 1);
      parts.forEach(part => part.setAlpha(alpha * furnishingReveal));
      for (const wall of walls) {
        wall.setAlpha(alpha * wallReveal).setY(15 * (1 - wallReveal));
      }
    }
  }

  private placementOpacity(cell: Cell) {
    return this.previewCell && sameCell(this.previewCell, cell) ? previewOpacity : 1;
  }

  private addRoom(cell: Cell, kind: number) {
    const art = venueArt(kind);
    const point = iso(cell.x, cell.y);
    const image = this.scene.add.image(point.x, point.y, art.key);
    return image.setOrigin(0.5, art.anchorY).setScale(art.tileWidth / image.width);
  }

  private addInteriorSprite(name: Furniture, room: Cell, footprint: Footprint, rotated = false, id?: string) {
    const key = `interior-sprite-${name}`;
    if (!this.scene.textures.exists(key)) {
      return null;
    }
    const booth = name === 'booth' ? boothPlacement(room, footprint, rotated) : undefined;
    const fit = booth ?? interiorSpritePlacement(interiorFrames[name], room, footprint, rotated);
    const create = (texture: string) => this.scene.add.image(fit.point.x, fit.point.y, texture)
      .setOrigin(fit.originX, fit.originY).setDisplaySize(fit.width, fit.height).setFlipX(rotated);
    const layered = id !== undefined && this.scene.textures.exists(`${key}-2`);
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
    const base = this.scene.add.graphics();
    group.add(base);
    const material: MaterialLayer = (graphics, material, face, opacity) => {
      const texture = materialImage(this.scene, material, face, opacity);
      if (!texture) {
        return graphics;
      }
      const next = this.scene.add.graphics();
      group.add([texture, next]);
      return next;
    };
    return { base, material };
  }

  render({
    shops, land, corridors, roomDoors, roomWalls, generator, layout, previewCell, showStreetEntry, showLand
  }: FloorRenderState) {
    this.previewCell = previewCell;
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
    this.previewFloor.clear();
    this.floorMaterials.removeAll(true);
    this.landFloor.clear();
    this.roomAnchors.clear();
    this.entryFrame.clear().setAlpha(1);
    this.entryOpen = undefined;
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
    if (layout) {
      const { at: { x, y }, direction: [dx] } = layout.entry;
      const [halfWidth, halfDepth] = dx ? [0.05, 0.2] : [0.2, 0.05];
      this.scenery.push({ object: this.entryFrame, bounds: {
        minX: x - halfWidth, minY: y - halfDepth, maxX: x + halfWidth, maxY: y + halfDepth
      } });
    }
    const groups = groupRooms(shops);
    const neighbors = [...shops, ...corridors];
    const edges = roomEdges({ shops, corridors, roomDoors, roomWalls });
    const streetEntry = showStreetEntry ? layout?.entry : undefined;
    if (streetEntry) {
      const { at, outside, direction: [dx, dy] } = streetEntry;
      const inside = { x: Math.round(at.x - dx * 0.1), y: Math.round(at.y - dy * 0.1) };
      this.entryFrame.setAlpha(this.placementOpacity(inside));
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
      const wall = this.scene.add.container();
      const { base, material } = this.artLayer(wall);
      drawRoomWall(base, edge, material);
      drawWallAnchors(this.roomAnchors, edge);
      const footprint: Footprint = edge.axis === 'x' ? [0, 0, floorCells, 0] : [0, 0, 0, floorCells];
      this.scenery.push({ object: wall, bounds: groundBounds(edge.anchor, footprint) });
      return wall;
    };
    for (const cell of showLand ? land : emptyCells) {
      polygon(this.landFloor, top(cell.x - 0.495, cell.y - 0.495, 0.99, 0.99, 1), 0x536477);
      polygon(this.landFloor, top(cell.x - 0.472, cell.y - 0.472, 0.944, 0.944, 2), 0x313d4d);
    }
    if (generator) {
      const { x, y, level } = generator;
      const art = this.scene.add.graphics();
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
      const badge = this.scene.add.text(panel.x, panel.y, String(level), {
        fontFamily: 'monospace', fontSize: '8px', color: '#ffffff', backgroundColor: '#222832'
      }).setOrigin(0.5);
      const room = this.scene.add.container(0, 0, [art, badge]).setAlpha(this.placementOpacity(generator));
      this.scenery.push({ object: room, bounds: groundBounds(generator, [0, 0, floorCells, floorCells]) });
      drawRoomAnchors(this.roomAnchors, generator);
    }
    for (const cell of corridors) {
      const alpha = this.placementOpacity(cell);
      for (const edge of edgesByOwner.get(cell) ?? []) addWall(edge).setAlpha(alpha);
      drawCorridor(alpha === 1 ? this.roomFloors : this.previewFloor, cell, neighbors);
      const finish = materialImage(this.scene, 'corridorStone', corridorMaterial(cell), 0.26 * alpha);
      if (finish) {
        this.floorMaterials.add(finish);
      }
      const { bench, planter } = corridorFurniture(cell, neighbors);
      if (bench) {
        const detail = this.scene.add.graphics().setAlpha(alpha);
        drawCorridorBench(detail, cell, bench.bench, bench.lip);
        this.scenery.push({ object: detail, bounds: groundBounds(cell, bench.bench) });
      }
      this.addInteriorSprite('planter', cell, planter)?.sprite.setAlpha(alpha);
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
      const alpha = this.placementOpacity(shop);
      drawRoomFloor(alpha === 1 ? this.roomFloors : this.previewFloor, shop, [...floors, ...corridors]);
      const { material, face } = floorMaterial(shop);
      const floor = materialImage(this.scene, material, face, 0.68 * alpha);
      if (floor) {
        this.floorMaterials.add(floor);
      }
    }
    this.shopSprites = ordered.map(shop => {
      const point = iso(shop.x, shop.y);
      const group = groups.find(rooms => rooms.includes(shop)) ?? [shop];
      const image = cutaways.has(shop) ? this.scene.add.container() : this.addRoom(shop, shop.kind);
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
        glow(this.shopLights, point.x, point.y + 6, 70, catalog[shop.kind].color, 0.11 * this.placementOpacity(shop));
        this.scenery.push({ object: image, bounds: groundBounds(shop, [0, 0, floorCells, floorCells]) });
      }
      return { shop, image, parts, walls };
    });
    for (const visit of layout?.visits ?? []) {
      this.roomAnchors.lineStyle(0.65, 0x79dfef, 0.42)
        .strokePoints(visit.path.map(({ x, y }) => iso(x, y, floorHeight)));
    }
    for (const group of groupRooms(shops)) {
      const counter = catalog[group[0].kind].sharedCounter ? groupCounter(group) : undefined;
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
    this.scenery = orderByOcclusion(this.scenery);
    this.scenery.forEach(({ object }, index) => object.setDepth(sceneryDepth + 2 * index));
    for (const { base, overlays } of this.layeredFurniture.values()) {
      overlays.forEach((part, index) => part.setDepth(base.depth + (index + 1) / 2));
    }
  }

  clickedFurniture(point: Point) {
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
      if (this.scene.textures.getPixelAlpha(x, y, `interior-sprite-${furniture.name}`) > 45) {
        hit = furniture;
        hitImage = image;
        depth = image.depth;
      }
    }
    const canvas = hit && this.scene.textures.get(`interior-sprite-${hit.name}`).getSourceImage();
    return hit && hitImage && canvas instanceof HTMLCanvasElement
      ? { ...hit, image: canvas.toDataURL(), flipped: hitImage.flipX } : undefined;
  }

  clickedShop(point: Point) {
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
      if (this.scene.textures.getPixelAlpha(x, y, image.texture.key) > 45) {
        return shop;
      }
    }
    return undefined;
  }
}
