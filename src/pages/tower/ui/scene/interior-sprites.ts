import type { Cell, FurnitureSprite, Footprint } from '../../../../entities/tower';
import { roomPoint } from './room-projection';
import type { Graphics } from './scene-art';

export const interiorAtlases = {
  tables: new URL('../assets/interiors/table-sprites.png', import.meta.url).href,
  fixtures: new URL('../assets/interiors/interior-fixtures.png', import.meta.url).href,
  displayCase: new URL('../assets/interiors/display-case-v2.png', import.meta.url).href
};

export type Furniture = FurnitureSprite;
export type FurnitureLayer = (item: Furniture, room: Cell, footprint: Footprint, rotated?: boolean) => Graphics | null;
type Pixel = readonly [x: number, y: number];
type Frame = {
  atlas: keyof typeof interiorAtlases;
  crop: readonly [left: number, top: number, width: number, height: number];
  feet: readonly Pixel[];
  maxHeight?: number;
};

export const interiorFrames: Record<Furniture, Frame> = {
  booth: {
    atlas: 'tables',
    crop: [80, 83, 495, 486],
    feet: [[90, 415], [351, 558], [564, 449], [302, 309]]
  },
  communal: {
    atlas: 'tables',
    crop: [670, 109, 550, 460],
    feet: [[695, 351], [1004, 560], [1181, 474], [866, 267]]
  },
  counter: {
    atlas: 'tables',
    crop: [78, 641, 491, 586],
    feet: [[94, 1163], [205, 1217], [553, 1052], [441, 991], [318, 1211], [516, 1119]]
  },
  cyanCabinet: {
    atlas: 'fixtures',
    crop: [122, 24, 278, 472],
    feet: [[139, 435], [246, 488], [378, 424], [272, 371]],
    maxHeight: 24
  },
  pinkCabinet: {
    atlas: 'fixtures',
    crop: [640, 24, 279, 472],
    feet: [[657, 435], [765, 488], [897, 424], [790, 371]],
    maxHeight: 24
  },
  dance: {
    atlas: 'fixtures',
    crop: [50, 611, 420, 297],
    feet: [[61, 781], [257, 899], [460, 778], [258, 660]]
  },
  display: {
    atlas: 'displayCase',
    crop: [376, 354, 786, 516],
    feet: [[383, 691], [768, 864], [1154, 690], [769, 517]]
  },
  shelf: {
    atlas: 'fixtures',
    crop: [48, 1008, 422, 506],
    feet: [[55, 1460], [125, 1505], [459, 1358], [389, 1313]],
    maxHeight: 32
  },
  planter: {
    atlas: 'fixtures',
    crop: [586, 1033, 367, 455],
    feet: [[623, 1400], [767, 1478], [911, 1400], [767, 1322]],
    maxHeight: 19
  }
};

const referenceRoom = { x: 0, y: 0 };
const origin = roomPoint(referenceRoom, 0, 0);
const right = roomPoint(referenceRoom, 1, 0);
const down = roomPoint(referenceRoom, 0, 1);
const a = right.x - origin.x;
const b = right.y - origin.y;
const c = down.x - origin.x;
const d = down.y - origin.y;
const determinant = a * d - b * c;

// Measure an object's contact points in room coordinates. Placement uses a single scale for
// the whole illustration, so matching the grid never changes the shape of the sprite.
export function interiorSpriteFit({ crop, feet, maxHeight }: Frame, footprint: Footprint) {
  const u = feet.map(([x, y]) => (d * x - c * y) / determinant);
  const v = feet.map(([x, y]) => (a * y - b * x) / determinant);
  const minU = Math.min(...u);
  const maxU = Math.max(...u);
  const minV = Math.min(...v);
  const maxV = Math.max(...v);
  const centerU = (minU + maxU) / 2;
  const centerV = (minV + maxV) / 2;
  const [left, top, width, height] = crop;
  const floorScale = Math.min(footprint[2] / (maxU - minU), footprint[3] / (maxV - minV));
  const scale = maxHeight === undefined ? floorScale : Math.min(floorScale, maxHeight / height);
  return {
    originX: (a * centerU + c * centerV - left) / width,
    originY: (b * centerU + d * centerV - top) / height,
    width: width * scale,
    height: height * scale,
    groundWidth: (maxU - minU) * scale,
    groundDepth: (maxV - minV) * scale
  };
}

export function interiorSpritePlacement(frame: Frame, room: Cell, footprint: Footprint, mirrored = false) {
  const [column, row, width, depth] = footprint;
  const centerColumn = column + width / 2;
  const centerRow = row + depth / 2;
  const point = roomPoint(room, centerColumn, centerRow);
  const fit = interiorSpriteFit(frame, mirrored ? [column, row, depth, width] : footprint);
  const originX = mirrored ? 1 - fit.originX : fit.originX;
  const [groundWidth, groundDepth] = mirrored ? [fit.groundDepth, fit.groundWidth] : [fit.groundWidth, fit.groundDepth];
  const [left, top, cropWidth, cropHeight] = frame.crop;
  const projectPixel = ([x, y]: Pixel) => {
    const localX = (x - left) / cropWidth;
    return {
      x: point.x + ((mirrored ? 1 - localX : localX) - originX) * fit.width,
      y: point.y + ((y - top) / cropHeight - fit.originY) * fit.height
    };
  };
  return {
    ...fit, point, originX, projectPixel,
    ground: [centerColumn - groundWidth / 2, centerRow - groundDepth / 2, groundWidth, groundDepth] as Footprint,
    feet: frame.feet.map(projectPixel)
  };
}
