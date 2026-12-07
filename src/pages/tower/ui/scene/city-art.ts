import { box, front, glow, iso, line, polygon, side, top, type Graphics } from './scene-art';

type Block = { x: number; y: number; w: number; d: number; base: number; roof: number; tint: number };

const distantColors = [
  [0x30374f, 0x222b43, 0x282f49],
  [0x3c3a55, 0x2a2a46, 0x32304e],
  [0x344256, 0x222f47, 0x293950]
] as const;
const streetColors = [
  [0x3d4b5e, 0x232e43, 0x2c3a51],
  [0x46445d, 0x2b2c45, 0x37314d],
  [0x394b59, 0x253444, 0x2c4150]
] as const;
const bulbs = [0xf8b982, 0x8caccd, 0x79c6be, 0xcf9bc6];

function skyline(g: Graphics, lift = 0, columnsOffset = 0) {
  for (let row = 0; row < 4; row++) {
    const sum = -8.7 + row * 1.65;
    for (let column = 0; column < 31; column++) {
      const step = -14 + column * 0.94 + (row % 2) * 0.37 + columnsOffset;
      const x = (sum + step) / 2;
      const y = (sum - step) / 2;
      const seed = (column * 13 + row * 7) % 17;
      const width = 0.29 + seed % 5 * 0.069;
      const base = -252 + row * 18 + lift;
      const roof = base + 52 + seed * 6;
      const color = distantColors[seed % 3];
      box(g, x, y, width, width * 0.78, base, roof, color);
      if (seed % 3 === 0) {
        box(g, x + width * 0.14, y + width * 0.11, width * 0.56, width * 0.45, roof, roof + 11, color);
        const beacon = iso(x + width * 0.44, y + width * 0.33, roof + 19);
        line(g, iso(x + width * 0.44, y + width * 0.33, roof + 11), beacon, 0x68718b, 0.5);
        g.fillStyle(0xd4859c, 0.65).fillRect(beacon.x, beacon.y, 2, 2);
      }
      for (let floor = roof - 11; floor > base + 9; floor -= 9) {
        const lit = (seed + floor) % 3 !== 0;
        if (lit) {
          front(g, x + width * 0.21, y + width * 0.782, width * 0.25, floor, floor + 2, bulbs[seed % 4], 0.24 + row * 0.045);
        }
        side(g, x + width + 0.002, y + width * 0.29, width * 0.22, floor - 1, floor + 1, 0x889cc0, 0.18 + row * 0.038);
      }
    }
  }
}

function tower(g: Graphics, { x, y, w, d, base, roof, tint }: Block) {
  const colors = streetColors[tint % 3];
  const accent = bulbs[tint % bulbs.length];
  box(g, x, y, w, d, base, roof, colors);
  box(g, x + w * 0.12, y + d * 0.11, w * 0.66, d * 0.59, roof, roof + 8, colors);
  front(g, x, y + d + 0.002, w, roof - 5, roof - 3, 0x698095, 0.48);
  side(g, x + w + 0.002, y, d, roof - 5, roof - 3, 0x7592a6, 0.54);
  const columns = Math.max(2, Math.floor(w * 4));
  const bays = Math.max(2, Math.floor(d * 4));
  for (let floor = roof - 16, row = 0; floor > base + 8; floor -= 13, row++) {
    front(g, x + w * 0.045, y + d + 0.003, w * 0.91, floor - 1, floor + 6, 0x11192c, 0.62);
    side(g, x + w + 0.003, y + d * 0.045, d * 0.91, floor - 1, floor + 6, 0x172337, 0.63);
    for (let column = 0; column < columns; column++) {
      const tone = (row * 11 + column * 13 + tint * 7) % 17;
      front(g, x + (column + 0.23) * w / columns, y + d + 0.004, w * 0.58 / columns, floor + 1, floor + 5, tone > 5 ? accent : 0x7589a6, tone > 5 ? 0.58 : 0.21);
    }
    for (let bay = 0; bay < bays; bay++) {
      const tone = (row * 7 + bay * 13 + tint * 11) % 19;
      side(g, x + w + 0.004, y + (bay + 0.24) * d / bays, d * 0.51 / bays, floor + 1, floor + 5, tone > 9 ? bulbs[(tint + 1) % bulbs.length] : 0x8097b3, tone > 9 ? 0.5 : 0.23);
    }
  }
  const antennaX = x + w * 0.44;
  const antennaY = y + d * 0.4;
  const beacon = iso(antennaX, antennaY, roof + 24);
  line(g, iso(antennaX, antennaY, roof + 7), beacon, 0x61778a, 0.8);
  glow(g, beacon.x, beacon.y, 10, 0xe87598, 0.21);
  g.fillStyle(0xff9aab).fillRect(beacon.x - 1, beacon.y, 3, 2);
}

export function drawCity(g: Graphics) {
  g.fillStyle(0x191f35).fillRect(-1700, -1800, 4100, 4200);
  for (let i = 0; i < 36; i++) {
    const r = 30 + Math.round(i * 0.46);
    const b = 51 + Math.round(i * 0.47);
    g.fillStyle((r << 16) | (Math.round(r * 0.98) << 8) | b).fillRect(-380, -160 + i * 12, 1720, 12);
  }
  skyline(g, 191, 0.41);
  skyline(g, 96, -0.39);
  skyline(g);

  const road = -110;
  polygon(g, top(-3.1, -3.1, 17.4, 17.4, road), 0x161f33);
  polygon(g, top(-2.2, 7.1, 16, 1.6, road + 1), 0x263346);
  polygon(g, top(7.1, -2.2, 1.6, 16, road + 2), 0x263346);
  for (let i = -2; i < 14; i++) {
    line(g, iso(i, 7.92, road + 3), iso(i + 0.45, 7.92, road + 3), 0x698392, 0.55, 2);
    line(g, iso(7.92, i, road + 3), iso(7.92, i + 0.45, road + 3), 0x698392, 0.55, 2);
    line(g, iso(i, 8.67, road + 3), iso(i + 0.9, 8.67, road + 3), 0x51637c, 0.59);
    line(g, iso(8.67, i, road + 3), iso(8.67, i + 0.9, road + 3), 0x51637c, 0.59);
  }
  const blocks: Block[] = [
    { x: -3.7, y: -2.1, w: 1.6, d: 1.8, base: -158, roof: 35, tint: 1 },
    { x: -1.6, y: -3.2, w: 1.1, d: 1.64, base: -131, roof: 54, tint: 3 },
    { x: -3.1, y: 1.1, w: 1.06, d: 1.44, base: -119, roof: 37, tint: 2 },
    { x: 0.60, y: -2.7, w: 1.28, d: 1.4, base: -136, roof: 61, tint: 0 },
    { x: 3.27, y: -2.65, w: 1.31, d: 1.17, base: -120, roof: 83, tint: 2 },
    { x: -3.4, y: 4.7, w: 1.41, d: 1.31, base: -110, roof: 66, tint: 0 },
    { x: 5.3, y: -2.61, w: 1.18, d: 1.48, base: -110, roof: 41, tint: 1 },
    { x: -2.6, y: 7.7, w: 1.22, d: 1.24, base: -110, roof: 19, tint: 1 },
    { x: 8.18, y: -2.55, w: 1.19, d: 1.64, base: -110, roof: 45, tint: 0 },
    { x: 8.82, y: 0.36, w: 1.15, d: 1.21, base: -110, roof: -15, tint: 2 },
    { x: 0.0, y: 8.93, w: 1.46, d: 1.1, base: -110, roof: -33, tint: 2 },
    { x: 10.1, y: 4.5, w: 1.6, d: 1.6, base: -110, roof: -15, tint: 1 },
    { x: 4.8, y: 10.0, w: 1.4, d: 1.8, base: -110, roof: -29, tint: 0 },
    { x: 9.2, y: 9.6, w: 1.4, d: 1.9, base: -110, roof: -15, tint: 2 },
    { x: 11.6, y: 9.14, w: 1.2, d: 1.37, base: -110, roof: -35, tint: 3 },
    { x: 8.95, y: 12.02, w: 1.65, d: 1.62, base: -110, roof: -12, tint: 1 }
  ];
  for (const block of blocks) {
    tower(g, block);
  }

  box(g, -0.35, -0.35, 6.7, 6.7, road, -30, [0x263448, 0x202c40, 0x27354d]);
  for (let i = 0; i < 7; i++) {
    front(g, i - 0.12, 6.353, 0.34, -85, -42, 0x111a2b);
    side(g, 6.353, i - 0.12, 0.34, -85, -42, 0x192338);
    front(g, i - 0.08, 6.355, 0.24, -77, -74, 0x709aa9, 0.6);
    side(g, 6.355, i - 0.08, 0.24, -55, -52, 0x6ab5b4, 0.57);
  }

  box(g, 6.3, -0.31, 2.8, 0.7, -15, -1, [0x414d5e, 0x2d3d50, 0x35485d]);
  line(g, iso(6.31, 0.39, 2), iso(9.08, 0.39, 2), 0x73c2bd, 0.78, 2);
  for (let i = 0; i < 8; i++) {
    const x = 6.47 + i * 0.34;
    line(g, iso(x, 0.39, 0), iso(x, 0.39, 8), 0x75a8b8, 0.65, 2);
  }
  line(g, iso(6.43, 0.39, 8), iso(8.86, 0.39, 8), 0x819fb0, 0.6);
  box(g, 8.64, -0.45, 0.68, 0.93, road, 5, [0x485c71, 0x28384d, 0x3a5167]);
  front(g, 8.69, 0.481, 0.55, -10, -5, 0x81d0c3, 0.78);
}
