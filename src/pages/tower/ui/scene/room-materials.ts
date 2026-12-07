import Phaser from 'phaser';
import type { Graphics, Point } from './scene-art';
import { floorCells } from '../../../../entities/tower';
import { tableOutline } from './room-projection';

const atlasKey = 'room-materials';
const atlasUrl = new URL('../assets/interiors/room-materials.png', import.meta.url).href;
const detailKey = 'table-materials';
const detailUrl = new URL('../assets/interiors/table-materials.png', import.meta.url).href;
const materials = {
  ramenFloor: [0, 0],
  arcadeFloor: [1, 0],
  marketFloor: [2, 0],
  ramenWall: [0, 1],
  arcadeWall: [1, 1],
  marketWall: [2, 1],
  cabinetEnamel: [1, 2],
  seatVinyl: [2, 2]
} as const;
const details = {
  boothTable: [0, 0],
  communalTable: [1, 0],
  counterTable: [0, 1],
  corridorStone: [1, 1]
} as const;

type Detail = keyof typeof details;
export type Material = keyof typeof materials | Detail;
type Face = [origin: Point, right: Point, down: Point];
export type MaterialLayer = (graphics: Graphics, material: Material, face: Face, opacity: number) => Graphics;
const texelsPerUnit = 3;

function isDetail(material: Material): material is Detail {
  return Object.hasOwn(details, material);
}

function paintSwatch(context: CanvasRenderingContext2D, source: HTMLImageElement, material: Material) {
  const [column, row] = isDetail(material) ? details[material] : materials[material];
  const columns = isDetail(material) ? 2 : 3;
  const width = source.naturalWidth / columns;
  const height = source.naturalHeight / columns;
  const x = column * width;
  const y = row * height;
  if (material === 'arcadeFloor' || material === 'marketFloor') {
    // The atlas shows sample grout lines. Each in-game tile uses the interior of a single sample.
    const [offset, scale] = material === 'arcadeFloor' ? [0.385, 0.235] : [0.08, 0.34];
    for (let u = 0; u < floorCells; u++) {
      for (let v = 0; v < floorCells; v++) {
        context.drawImage(source, x + width * offset, y + height * offset, width * scale, height * scale,
          (u + 0.023) / floorCells, (v + 0.023) / floorCells, 0.954 / floorCells, 0.954 / floorCells);
      }
    }
    return;
  }
  const isTable = isDetail(material) && material !== 'corridorStone';
  const inset = Math.min(width, height) * (isTable ? 0.008 : 0.045);
  if (isTable) {
    context.beginPath();
    const [[firstX, firstY], ...rest] = tableOutline;
    context.moveTo(firstX, firstY);
    for (const [u, v] of rest) {
      context.lineTo(u, v);
    }
    context.closePath();
    context.clip();
  }
  context.drawImage(source, x + inset, y + inset, width - inset * 2, height - inset * 2, 0, 0, 1, 1);
}

export function preloadRoomMaterials(scene: Phaser.Scene) {
  scene.load.image(atlasKey, atlasUrl);
  scene.load.image(detailKey, detailUrl);
}

export function materialImage(scene: Phaser.Scene, material: Material, [origin, right, down]: Face, opacity: number) {
  const sourceKey = isDetail(material) ? detailKey : atlasKey;
  if (!scene.textures.exists(sourceKey)) {
    return undefined;
  }
  const source = scene.textures.get(sourceKey).getSourceImage();
  if (!(source instanceof HTMLImageElement)) {
    return undefined;
  }
  const [ax, ay, bx, by] = [right.x - origin.x, right.y - origin.y, down.x - origin.x, down.y - origin.y]
    .map(value => Number(value.toFixed(5)));
  const left = Math.floor(Math.min(0, ax, bx, ax + bx));
  const top = Math.floor(Math.min(0, ay, by, ay + by));
  const width = Math.ceil(Math.max(0, ax, bx, ax + bx)) - left;
  const height = Math.ceil(Math.max(0, ay, by, ay + by)) - top;
  const key = `${atlasKey}:${material}:${[ax, ay, bx, by].join(',')}`;
  if (!scene.textures.exists(key)) {
    const texture = scene.textures.createCanvas(key, width * texelsPerUnit, height * texelsPerUnit);
    if (!texture) {
      return undefined;
    }
    const context = texture.getContext();
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.setTransform(ax * texelsPerUnit, ay * texelsPerUnit, bx * texelsPerUnit, by * texelsPerUnit,
      -left * texelsPerUnit, -top * texelsPerUnit);
    paintSwatch(context, source, material);
    texture.refresh().setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
  return scene.add.image(origin.x + left, origin.y + top, key)
    .setOrigin(0)
    .setDisplaySize(width, height)
    .setAlpha(opacity);
}
