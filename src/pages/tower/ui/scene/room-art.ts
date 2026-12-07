import {
  type Cell,
  type Shop,
  corridorSideIsOpen,
  corridorSides,
  floorCells,
  floorHeight,
  groupCounter,
  interiors,
  roomFurniture,
  roomWorld,
  wallLevels,
  type Footprint,
  type Wall,
  roomWallHeight,
  type RoomEdge
} from '../../../../entities/tower';
import { box, front, glow, iso, line, polygon, side, top, type Graphics } from './scene-art';
import { roomPoint, tableOutline } from './room-projection';
import type { Material, MaterialLayer } from './room-materials';
import type { FurnitureLayer } from './interior-sprites';

const palettes = [
  { floor: 0x704638, trim: 0x3e2730, wall: 0x854d38, light: 0xffc187, floorMap: 'ramenFloor', wallMap: 'ramenWall' },
  { floor: 0x48365a, trim: 0x2d233e, wall: 0x664078, light: 0xf6a3fd, floorMap: 'arcadeFloor', wallMap: 'arcadeWall' },
  { floor: 0x35535b, trim: 0x20323f, wall: 0x365966, light: 0x8befd0, floorMap: 'marketFloor', wallMap: 'marketWall' }
] as const;

function shopPalette(shop: Shop) {
  const base = palettes[shop.kind];
  const finish = shop.style?.finish === 'industrial'
    ? { floor: 0x404853, wall: 0x485565, trim: 0x222d3b, floorMap: 'corridorStone', wallMap: 'marketWall' } as const
    : {};
  const lighting = shop.style?.lighting;
  return { ...base, ...finish, light: lighting === 'warm' ? 0xffb46f : lighting === 'cool' ? 0x75edff : base.light };
}

const warmRim = [0xbe8060, 0x9371b3, 0x72a79e];

export function drawQuarterWalkways(g: Graphics) {
  polygon(g, top(1.11, 1.14, 2.81, 2.79, 0), 0x344251);
  polygon(g, top(1.17, 1.2, 2.69, 2.67, 0), 0x283444);
  polygon(g, top(1.31, 1.34, 2.41, 2.38, 0), 0x45515b);
  for (let i = 0; i < 7; i++) {
    polygon(g, top(1.22 + i * 0.376, 3.79, 0.24, 0.028, 0), 0x718c9c, 0.77);
    polygon(g, top(3.79, 1.24 + i * 0.376, 0.028, 0.24, 0), 0x718c9c, 0.77);
  }
  for (const [x, y] of [[1.23, 1.45], [3.65, 1.29], [1.32, 3.61], [3.70, 3.72]]) {
    const point = iso(x, y, 0);
    glow(g, point.x, point.y, 26, 0x81d0c3, 0.075);
    box(g, x - 0.042, y - 0.042, 0.084, 0.084, 0, 5, [0x9be5d2, 0x465b68, 0x607a83]);
  }
}

export function drawCorridor(g: Graphics, room: Cell, neighbors: Cell[]) {
  surface(g, room, [0, 0, floorCells, floorCells], 0, 0x263645);
  surface(g, room, [0.20, 0.20, 4.60, 4.60], 0, 0x314654);
  surface(g, room, [1.3, 1.3, 2.4, 2.4], 0, 0x627d85);
  for (const side of corridorSides) {
    if (corridorSideIsOpen(room, neighbors, side.delta)) {
      surface(g, room, side.path, 0, 0x627d85);
      surface(g, room, side.marker, 0.01, 0x8dd9cd);
    } else {
      surface(g, room, side.path, 0, 0x3e5360);
    }
  }
  for (const [u, v] of [[1.14, 1.14], [3.73, 1.14], [1.14, 3.73], [3.73, 3.73]]) {
    surface(g, room, [u, v, 0.13, 0.13], 0.01, 0xbaf3df);
  }
  for (const i of [1.3, 2.5, 3.7]) {
    line(g, roomPoint(room, i, 1.3), roomPoint(room, i, 3.7), 0x253e4a, 0.42, 1);
    line(g, roomPoint(room, 1.3, i), roomPoint(room, 3.7, i), 0x253e4a, 0.42, 1);
  }
}

export function drawCorridorBench(g: Graphics, room: Cell, bench: Footprint, lip: Footprint) {
  piece(g, room, bench, 0, 0.11, [0x47616d, 0x233440, 0x364755]);
  piece(g, room, bench, 0.11, 0.32, [0xbd9268, 0x5b4743, 0x846857]);
  piece(g, room, lip, 0.32, 0.52, [0xd3a477, 0x6c5550, 0x977662]);
}

type Colors = readonly [number, number, number];

function topFace(room: Cell, [column, row, width, depth]: Footprint, level: number): [
  ReturnType<typeof roomPoint>, ReturnType<typeof roomPoint>, ReturnType<typeof roomPoint>
] {
  return [
    roomPoint(room, column, row, level),
    roomPoint(room, column + width, row, level),
    roomPoint(room, column, row + depth, level)
  ];
}

export function floorMaterial(room: Shop) {
  return { material: shopPalette(room).floorMap, face: topFace(room, [0, 0, floorCells, floorCells], 0) };
}

export function corridorMaterial(room: Cell) {
  return topFace(room, [0, 0, floorCells, floorCells], 0);
}

function texturedTop(g: Graphics, layer: MaterialLayer, room: Cell, footprint: Footprint, level: number, material: Material, opacity = 0.48) {
  return layer(g, material, topFace(room, footprint, level), opacity);
}

function texturedSide(g: Graphics, layer: MaterialLayer, room: Cell, [column, row, width, depth]: Footprint,
  low: number, high: number, material: Material, opacity: number) {
  const edge = column + width;
  return layer(g, material, [
    roomPoint(room, edge, row, high),
    roomPoint(room, edge, row + depth, high),
    roomPoint(room, edge, row, low)
  ], opacity);
}

const wood: Colors = [0xe3aa70, 0x9a6145, 0xb47853];
const copper: Colors = [0xf8c780, 0xb7714d, 0xd38f59];
const steel: Colors = [0x93a4ad, 0x53646d, 0x657880];
const teal: Colors = [0x82c4aa, 0x327973, 0x54968a];
const purple: Colors = [0x9e81cb, 0x49365f, 0x6a4e89];

function surface(g: Graphics, room: Cell, [column, row, width, depth]: Footprint, level: number, color: number, alpha = 1) {
  const { x, y, z } = roomWorld(room, column, row, level);
  polygon(g, top(x, y, width / floorCells, depth / floorCells, z), color, alpha);
}

function piece(g: Graphics, room: Cell, [column, row, width, depth]: Footprint, low: number, high: number, colors: Colors) {
  const start = roomWorld(room, column, row, low);
  const end = roomWorld(room, column, row, high);
  box(g, start.x, start.y, width / floorCells, depth / floorCells, start.z, end.z, colors);
}

function face(g: Graphics, room: Cell, wall: Wall, column: number, row: number, size: number, low: number, high: number, color: number) {
  const start = roomWorld(room, column, row, low);
  const end = roomWorld(room, column, row, high);
  if (wall === 'x') {
    front(g, start.x, start.y, size / floorCells, start.z, end.z, color);
  } else {
    side(g, start.x, start.y, size / floorCells, start.z, end.z, color);
  }
}

function plant(g: Graphics, room: Cell, footprint: Footprint) {
  const [u, v, w, d] = footprint;
  piece(g, room, footprint, 0, 0.43, [0x78554b, 0x76463c, 0x905848]);
  face(g, room, 'x', u + 0.1, v + d, w - 0.2, 0.27, 0.33, 0x82d2bc);
  const p = roomPoint(room, u + w / 2, v + d / 2, 0.62);
  g.fillStyle(0x244d40).fillEllipse(p.x, p.y, 13, 9);
  g.fillStyle(0x568b58).fillEllipse(p.x - 3, p.y - 2, 7, 7).fillEllipse(p.x + 3, p.y, 7, 6);
  g.fillStyle(0xa6c47b).fillRect(p.x - 1, p.y - 5, 3, 3);
}

function addPlanter(g: Graphics, room: Cell, footprint: Footprint, furniture: FurnitureLayer) {
  if (!furniture('planter', room, footprint)) {
    plant(g, room, footprint);
  }
}

function meal(g: Graphics, room: Cell, u: number, v: number, level: number) {
  const p = roomPoint(room, u, v, level);
  g.fillStyle(0x834c43).fillEllipse(p.x, p.y + 1, 7, 4);
  g.fillStyle(0xffedc6).fillEllipse(p.x, p.y, 6, 3);
  g.fillStyle(0xee9a54).fillEllipse(p.x, p.y, 3, 2);
}

function tableSlab(g: Graphics, room: Cell, [column, row, width, depth]: Footprint, level: number, layer: MaterialLayer, material: Material) {
  const upper = tableOutline.map(([u, v]) => roomPoint(room, column + u * width, row + v * depth, level));
  const lower = tableOutline.map(([u, v]) => roomPoint(room, column + u * width, row + v * depth, level - 0.15));
  for (let i = 0; i < upper.length; i++) {
    const next = (i + 1) % upper.length;
    if (upper[next].x < upper[i].x) {
      polygon(g, [upper[i], upper[next], lower[next], lower[i]], lower[next].y > lower[i].y ? 0xb27755 : 0x7d4d3e);
    }
  }
  polygon(g, upper, 0xf0ba7e);
  const inset = [column + 0.07, row + 0.07, width - 0.14, depth - 0.14] as const;
  return texturedTop(g, layer, room, inset, level, material, 0.88);
}

function placeSetting(g: Graphics, room: Cell, u: number, v: number, level: number, reversed = false) {
  surface(g, room, [u - 0.27, v - 0.23, 0.54, 0.46], level, 0x603f47, 0.83);
  meal(g, room, u, v, level + 0.012);
  const direction = reversed ? -1 : 1;
  const first = roomPoint(room, u + direction * 0.21, v - 0.15, level);
  const second = roomPoint(room, u + direction * 0.21, v + 0.11, level);
  line(g, first, second, 0xf9dcaa, 0.92, 0.9);
}

function tableLamp(g: Graphics, room: Cell, u: number, v: number, level: number) {
  const p = roomPoint(room, u, v, level);
  glow(g, p.x, p.y, 11, 0xffc780, 0.18);
  g.fillStyle(0x754840).fillEllipse(p.x, p.y, 5, 3);
  g.fillStyle(0xa96542).fillRect(p.x - 1.5, p.y - 5, 3, 5);
  g.fillStyle(0xffda91).fillRect(p.x - 0.8, p.y - 5, 1.6, 3.8);
}

function kitchen(g: Graphics, room: Cell, layer: MaterialLayer) {
  const { range, counter, seats } = interiors.kitchen;
  piece(g, room, range, 0, 0.76, steel);
  g = texturedTop(g, layer, room, range, 0.76, 'marketWall', 0.50);
  for (let v = 1; v < 4; v++) {
    face(g, room, 'y', 1, v + 0.08, 0.84, 0.1, 0.65, 0x273b49);
    face(g, room, 'y', 1, v + 0.2, 0.6, 0.52, 0.58, 0x81d8cd);
    const pot = roomPoint(room, 0.53, v + 0.5, 0.91);
    g.fillStyle(0x3e4650).fillRoundedRect(pot.x - 4.5, pot.y, 9, 4, 1.5);
    g.fillStyle(0xadb4b5).fillEllipse(pot.x, pot.y, 10, 5);
    g.fillStyle(0xffc575).fillEllipse(pot.x, pot.y - 0.5, 7, 3);
  }
  for (const v of [1, 3.8]) {
    piece(g, room, [0, v, 0.13, 0.13], 0.77, 1.56, steel);
  }
  piece(g, room, range, 1.50, 1.77, steel);
  g = texturedTop(g, layer, room, range, 1.77, 'marketWall', 0.45);
  face(g, room, 'y', 1, 1, 3, 1.52, 1.60, 0xffc477);
  piece(g, room, counter, 0, 0.59, wood);
  g = tableSlab(g, room, counter, 0.75, layer, 'counterTable');
  face(g, room, 'y', 4, 1.12, 2.76, 0.36, 0.43, 0xffb965);
  for (const seat of seats) {
    const [, row] = seat;
    placeSetting(g, room, 3.5, row + 0.5, 0.75);
    const p = roomPoint(room, 4.5, row + 0.5, 0.34);
    g.fillStyle(0x704237).fillRect(p.x - 1, p.y, 2, 4);
    g.fillStyle(0xe27156).fillEllipse(p.x, p.y, 8, 5);
    g.fillStyle(0xffa66d).fillEllipse(p.x, p.y - 1, 6, 3);
  }
}

function dining(g: Graphics, room: Cell, communal: boolean, layer: MaterialLayer, furniture: FurnitureLayer) {
  if (communal) {
    const { table, planter } = interiors.communal;
    surface(g, room, [0, 2, 5, 3], 0, 0x573543);
    surface(g, room, [0.12, 2.12, 4.76, 2.76], 0, 0xb8755b);
    surface(g, room, [0.24, 2.24, 4.52, 2.52], 0, 0x8c4855);
    const furnished = furniture('communal', room, interiors.communal.furnished);
    if (furnished) {
      addPlanter(furnished, room, planter, furniture);
      return;
    }
    for (const u of [1.35, 3.38]) {
      piece(g, room, [u - 0.14, 3.19, 0.52, 0.61], 0, 0.09, [0x77514c, 0x432d35, 0x684548]);
      piece(g, room, [u, 3.36, 0.24, 0.26], 0.09, 0.67, wood);
    }
    g = tableSlab(g, room, table, 0.82, layer, 'communalTable');
    for (const u of [1, 2, 3]) {
      placeSetting(g, room, u + 0.5, 3.59, 0.83);
      const stool = [u + 0.21, 4.18, 0.58, 0.56] as const;
      piece(g, room, stool, 0, 0.31, teal);
      g = texturedTop(g, layer, room, stool, 0.31, 'seatVinyl', 0.57);
    }
    tableLamp(g, room, 2.50, 3.18, 0.85);
    addPlanter(g, room, planter, furniture);
    return;
  }
  for (const [u, v, w, d] of interiors.booths) {
    surface(g, room, [u, v, w, d], 0, 0x60423c);
    const furnished = furniture('booth', room, [u, v, w, d]);
    if (furnished) {
      g = furnished;
      continue;
    }
    const bench = [u, v, w, 0.47] as const;
    const back = [u, v, w, 0.13] as const;
    piece(g, room, bench, 0, 0.31, teal);
    g = texturedTop(g, layer, room, bench, 0.31, 'seatVinyl', 0.68);
    piece(g, room, back, 0.31, 0.68, teal);
    g = texturedTop(g, layer, room, back, 0.68, 'seatVinyl', 0.52);
    piece(g, room, [u + 0.63, v + 0.76, 0.72, 0.47], 0, 0.10, [0x694d4a, 0x352d35, 0x514041]);
    piece(g, room, [u + 0.84, v + 0.91, 0.28, 0.23], 0.10, 0.66, wood);
    const table = [u + 0.13, v + 0.58, 1.74, 0.80] as const;
    g = tableSlab(g, room, table, 0.78, layer, 'boothTable');
    placeSetting(g, room, u + 0.53, v + 1.025, 0.78);
    placeSetting(g, room, u + 1.46, v + 1.025, 0.78, true);
    tableLamp(g, room, u + 1, v + 0.8, 0.79);
    const seat = [u + 0.25, v + 1.57, 1.5, 0.42] as const;
    piece(g, room, seat, 0, 0.31, teal);
    g = texturedTop(g, layer, room, seat, 0.31, 'seatVinyl', 0.68);
  }
  addPlanter(g, room, interiors.boothPlanter, furniture);
}

function arcade(g: Graphics, room: Cell, layer: MaterialLayer, furniture: FurnitureLayer) {
  const { cabinets, stage } = interiors.arcade;
  cabinets.forEach(([u, v, w, d], index) => {
    const neon = index === 0 ? 0x61e6ed : 0xff80ce;
    surface(g, room, [u, v, w, d], 0, 0x362b4a);
    const cabinet = [u, v, w, d] as const;
    const sprite = furniture(index === 0 ? 'cyanCabinet' : 'pinkCabinet', room, cabinet);
    if (sprite) {
      g = sprite;
      return;
    }
    piece(g, room, cabinet, 0, 1.35, purple);
    g = texturedTop(g, layer, room, cabinet, 1.35, 'cabinetEnamel', 0.55);
    g = texturedSide(g, layer, room, cabinet, 0, 1.35, 'cabinetEnamel', 0.62);
    face(g, room, 'x', u, v + d, w, 0.14, 0.21, neon);
    face(g, room, 'x', u + 0.1, v + d, 0.8, 0.54, 1.12, 0x21223a);
    face(g, room, 'x', u + 0.2, v + d, 0.6, 0.65, 1.03, neon);
    face(g, room, 'x', u + 0.1, v + d, 0.8, 1.18, 1.27, 0xffca79);
    piece(g, room, [u, v + d, w, 0.28], 0.44, 0.55, purple);
    const button = roomPoint(room, u + 0.7, v + d + 0.11, 0.59);
    g.fillStyle(0xffd675).fillRect(button.x, button.y, 2, 2);
  });
  if (furniture('dance', room, stage)) {
    return;
  }
  const [u, v] = stage;
  piece(g, room, stage, 0, 0.18, purple);
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 2; j++) {
      surface(g, room, [u + i + 0.08, v + j + 0.08, 0.84, 0.84], 0.18, i === j ? 0x64dfe7 : 0xf879d1);
      surface(g, room, [u + i + 0.35, v + j + 0.34, 0.30, 0.32], 0.19, 0xf7deff);
    }
  }
}

function cyberMarket(g: Graphics, room: Cell, layer: MaterialLayer, furniture: FurnitureLayer) {
  const { shelf, display, planter } = interiors.market;
  const shelves = furniture('shelf', room, shelf);
  if (shelves) {
    g = shelves;
  } else {
    piece(g, room, shelf, 0, 1.25, [0x668591, 0x233d4a, 0x365966]);
    g = texturedTop(g, layer, room, shelf, 1.25, 'marketWall');
    for (let v = 1; v < 4; v++) {
      face(g, room, 'y', 1, v + 0.09, 0.82, 0.42, 1.09, 0x35646e);
      face(g, room, 'y', 1, v + 0.22, 0.56, 0.58, 0.96, v === 2 ? 0xffbd76 : 0x85e9d8);
    }
  }
  const caseSprite = furniture('display', room, display);
  if (caseSprite) {
    g = caseSprite;
  } else {
    piece(g, room, display, 0, 0.65, [0x98dfd4, 0x326b73, 0x418592]);
    g = texturedSide(g, layer, room, display, 0, 0.65, 'marketWall', 0.6);
    face(g, room, 'x', 3.13, 4, 1.74, 0.34, 0.46, 0xa6ffe5);
    surface(g, room, [3.23, 2.25, 0.54, 0.55], 0.66, 0x2b4971);
    surface(g, room, [4.23, 3.12, 0.55, 0.55], 0.66, 0x4d759e);
  }
  addPlanter(g, room, planter, furniture);
}

export function drawRoomFloor(g: Graphics, room: Shop, rooms: Cell[]) {
  const { x, y, kind } = room;
  const p = shopPalette(room);
  if (!rooms.some(item => item.x === x && item.y === y + 1)) {
    front(g, x - 0.5, y + 0.5, 1, 0, floorHeight, p.trim);
    face(g, room, 'x', 0, floorCells, floorCells, -0.07, 0, warmRim[kind]);
  }
  if (!rooms.some(item => item.x === x + 1 && item.y === y)) {
    side(g, x + 0.5, y - 0.5, 1, 0, floorHeight, p.trim);
    face(g, room, 'y', floorCells, 0, floorCells, -0.07, 0, warmRim[kind]);
  }
  surface(g, room, [0, 0, floorCells, floorCells], 0, p.floor);
  for (let i = 0; i < floorCells; i++) {
    for (let j = 0; j < floorCells; j++) {
      const shade = ((x * floorCells + i) * 11 + (y * floorCells + j) * 7) % 13;
      surface(g, room, [i + 0.025, j + 0.025, 0.95, 0.95], 0, shade > 6 ? 0xf6c29d : 0x171222, 0.053 + shade * 0.007);
    }
  }
  if (room.style?.decor) {
    for (const [x, y] of [[0.35, 0.35], [4.38, 0.35], [0.35, 4.38], [4.38, 4.38]]) {
      surface(g, room, [x, y, 0.27, 0.27], 0.01, p.light, 0.8);
    }
  }
}

export function drawRoomWall(g: Graphics, edge: RoomEdge, layer: MaterialLayer) {
  const { anchor, axis, exterior, positive, negative, opening } = edge;
  const neutral = { floor: 0x384a57, trim: 0x263645, wall: 0x495f6f, light: 0x8dd9cd, wallMap: 'corridorStone' } as const;
  const positiveRoom = positive ?? (exterior ? negative : undefined);
  const negativeRoom = negative ?? (exterior ? positive : undefined);
  const palette = (room?: Shop) => room ? shopPalette(room) : neutral;
  const height = roomWallHeight(edge);
  const thickness = 0.12;
  const point = (along: number, across: number, level: number) => axis === 'x'
    ? roomPoint(anchor, along, across, level) : roomPoint(anchor, across, along, level);
  const drawFace = (start: number, end: number, across: number, room?: Shop) => {
    const kind = room?.kind;
    const p = palette(room);
    const strip = (from: number, to: number, low: number, high: number, color: number, alpha = 1) => {
      const first = Math.max(start, from), last = Math.min(end, to);
      if (first < last) polygon(g, [point(first, across, high), point(last, across, high),
        point(last, across, low), point(first, across, low)], color, alpha);
    };
    strip(start, end, 0, height, p.wall);
    if (height === wallLevels) {
      g = layer(g, p.wallMap, [point(start, across, height), point(end, across, height),
        point(start, across, 0)], axis === 'x' ? 0.64 : 0.53);
    }
    strip(start, end, 0, height * 0.19, p.trim);
    strip(start, end, height * 0.80, height * 0.88, p.light, kind === 0 ? 0.62 : 0.72);
    for (let i = 0; i < floorCells; i++) {
      strip(i + 0.07, i + 0.93, height * 0.25, height * 0.73, p.trim);
      strip(i + 0.12, i + 0.88, height * 0.30, height * 0.67, p.floor);
      if (kind === 0) {
        strip(i + 0.21, i + 0.79, height * 0.57, height * 0.61, p.light, 0.45);
        strip(i + 0.32, i + 0.72, height * 0.37, height * 0.41, p.light, 0.24);
      } else if (kind === 1) {
        strip(i + 0.21, i + 0.37, height * 0.38, height * 0.59, p.light, 0.75);
        strip(i + 0.43, i + 0.61, height * 0.45, height * 0.51, 0x86d3ff, 0.67);
      } else {
        strip(i + 0.22, i + 0.78, height * 0.42, height * 0.53, p.light, kind === 2 ? 0.72 : 0.40);
        strip(i + 0.67, i + 0.75, height * 0.56, height * 0.63, p.light, 0.65);
      }
    }
    if (height === wallLevels && room?.style?.sign) {
      strip(1.45, 3.55, height * 0.48, height * 0.85, p.trim);
      strip(1.55, 3.45, height * 0.53, height * 0.80, p.light);
      for (const x of [1.73, 2.45, 3.17]) strip(x, x + 0.1, height * 0.59, height * 0.74, p.trim);
    }
  };
  const segment = (start: number, end: number) => {
    if (end <= start) return;
    drawFace(start, end, -thickness, negativeRoom);
    drawFace(start, end, thickness, positiveRoom);
    const cap = (from: number, to: number, room?: Shop) => {
      polygon(g, [point(start, from, height), point(end, from, height),
        point(end, to, height), point(start, to, height)], palette(room).light, 0.78);
    };
    cap(-thickness, 0, negativeRoom);
    cap(0, thickness, positiveRoom);
    polygon(g, [point(end, -thickness, height), point(end, thickness, height),
      point(end, thickness, 0), point(end, -thickness, 0)], palette(positiveRoom).trim);
  };
  if (opening) {
    segment(0, opening.start);
    segment(opening.end, floorCells);
    line(g, point(opening.start, 0, 0.08), point(opening.end, 0, 0.08), palette(positiveRoom ?? negativeRoom).light, 0.8, 1.2);
  } else {
    segment(0, floorCells);
  }
  return g;
}

export function drawWallAnchors(g: Graphics, edge: RoomEdge) {
  if (roomWallHeight(edge) < wallLevels) return;
  const color = 0x9bffe9;
  for (let i = 0; i <= floorCells; i++) {
    for (let level = 1; level <= wallLevels; level++) {
      const point = edge.axis === 'x' ? roomPoint(edge.anchor, i, 0, level) : roomPoint(edge.anchor, 0, i, level);
      g.fillStyle(color, 0.91).fillCircle(point.x, point.y, 0.9);
    }
  }
}

export function drawRoomInterior(g: Graphics, room: Shop, group: Shop[], layer: MaterialLayer, furniture: FurnitureLayer) {
  if (room.zone === 'service') {
    for (const { name, base } of roomFurniture({ ...room, transferredFurniture: undefined }, group.indexOf(room))) {
      if (name === 'shelf' || name === 'planter') furniture(name, room, base);
    }
    if (room.kind === 0) {
      const counter = groupCounter(group);
      if (counter.shop === room) furniture('counter', room, counter.footprint, counter.placement.rotated);
    }
    return;
  }
  if (room.kind === 0) {
    const position = group.indexOf(room);
    if (!room.bare && position !== 0) {
      dining(g, room, position === 2, layer, furniture);
    }
    const counter = groupCounter(group);
    if (counter.shop === room && !furniture('counter', room, counter.footprint, counter.placement.rotated)
      && !room.counterPlacement) {
      kitchen(g, room, layer);
    }
  } else if (room.kind === 1) {
    arcade(g, room, layer, furniture);
  } else {
    cyberMarket(g, room, layer, furniture);
  }
}

export function drawRoomAnchors(g: Graphics, room: Cell) {
  const color = 0x9bffe9;
  for (let i = 0; i <= floorCells; i++) {
    line(g, roomPoint(room, i, 0), roomPoint(room, i, floorCells), color, 0.38, 1);
    line(g, roomPoint(room, 0, i), roomPoint(room, floorCells, i), color, 0.38, 1);
    for (let j = 0; j <= floorCells; j++) {
      const point = roomPoint(room, i, j);
      g.fillStyle(color, 0.87).fillCircle(point.x, point.y, 0.9);
    }
  }
}
