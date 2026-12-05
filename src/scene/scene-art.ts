import type Phaser from 'phaser';

export type Graphics = Phaser.GameObjects.Graphics;
export type Point = { x: number; y: number };

export const sceneWidth = 960;
export const sceneHeight = 660;
export const tileWidth = 49;
export const tileHeight = tileWidth / 2;
const originX = sceneWidth / 2;
const originY = 119;

export function iso(x: number, y: number, z = 0): Point {
  return { x: originX + (x - y) * tileWidth, y: originY + (x + y) * tileHeight - z };
}

export function floorViewBounds(cells: readonly { x: number; y: number }[], lift = 0) {
  const bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  for (const cell of cells.length ? cells : [{ x: 2.5, y: 2.5 }]) {
    const point = iso(cell.x, cell.y);
    bounds.minX = Math.min(bounds.minX, point.x);
    bounds.maxX = Math.max(bounds.maxX, point.x);
    bounds.minY = Math.min(bounds.minY, point.y);
    bounds.maxY = Math.max(bounds.maxY, point.y + lift);
  }
  return bounds;
}

export function groundAt(point: Point) {
  const a = (point.x - originX) / tileWidth;
  const b = (point.y - originY) / tileHeight;
  return { x: (a + b) / 2, y: (b - a) / 2 };
}

export function cellAt(point: Point) {
  const { x, y } = groundAt(point);
  return { x: Math.round(x), y: Math.round(y) };
}

export function polygon(g: Graphics, points: Point[], color: number, alpha = 1) {
  g.fillStyle(color, alpha).fillPoints(points, true);
}

export function line(g: Graphics, a: Point, b: Point, color: number, alpha = 1, width = 1) {
  g.lineStyle(width, color, alpha).lineBetween(a.x, a.y, b.x, b.y);
}

export function top(x: number, y: number, w: number, d: number, z: number) {
  return [iso(x, y, z), iso(x + w, y, z), iso(x + w, y + d, z), iso(x, y + d, z)];
}

export function front(g: Graphics, x: number, y: number, w: number, low: number, high: number, color: number, alpha = 1) {
  polygon(g, [iso(x, y, high), iso(x + w, y, high), iso(x + w, y, low), iso(x, y, low)], color, alpha);
}

export function side(g: Graphics, x: number, y: number, d: number, low: number, high: number, color: number, alpha = 1) {
  polygon(g, [iso(x, y, high), iso(x, y + d, high), iso(x, y + d, low), iso(x, y, low)], color, alpha);
}

export function box(g: Graphics, x: number, y: number, w: number, d: number, low: number, high: number, colors: readonly [number, number, number]) {
  front(g, x, y + d, w, low, high, colors[1]);
  side(g, x + w, y, d, low, high, colors[2]);
  polygon(g, top(x, y, w, d, high), colors[0]);
}

export const towerFloorHeight = 42;

export type TowerCell = { x: number; y: number; kind: 'room' | 'corridor' | 'fixture' | 'support' };

export function drawTowerFacade(g: Graphics, levels: TowerCell[][], entry: Point) {
  const active = levels.length - 1;
  const lights = [0xe8a45c, 0xc878f2, 0x55e0c3];
  for (const [level, cells] of levels.entries()) {
    const low = -(active - level) * towerFloorHeight;
    const high = low + towerFloorHeight;
    const occupied = cells.filter(cell => cell.kind !== 'support');
    const ordered = [...cells].sort((a, b) => a.x + a.y - b.x - b.y);
    for (const cell of ordered) {
      const { x, y, kind } = cell;
      const left = x - 0.5;
      const back = y - 0.5;
      const right = x + 0.5;
      const frontEdge = y + 0.5;
      if (level === active) {
        box(g, left, back, 1, 1, -2, 2, [0x3e4c61, 0x536983, 0x59748e]);
        continue;
      }
      if (kind === 'support') {
        for (const column of [left + 0.13, right - 0.24]) {
          box(g, column, back + 0.70, 0.11, 0.11, low, high, [0x6a829b, 0x30465b, 0x405e75]);
        }
        line(g, iso(left + 0.18, back + 0.75, low + 3), iso(right - 0.18, back + 0.75, high - 4), 0x4c6982, 1, 3);
        box(g, left, back + 0.68, 1, 0.15, high - 5, high, [0x667f97, 0x344c65, 0x476780]);
        continue;
      }
      const light = lights[level % lights.length];
      const isEntry = level === 0 && Math.abs(entry.x - x) < 0.5 && entry.y === frontEdge;
      if (!occupied.some(item => item.x === x && item.y === y + 1)) {
        front(g, left, frontEdge, 1, low, high, 0x1d2b40);
        if (!isEntry) {
          front(g, left + 0.12, frontEdge, 0.76, low + 9, high - 8, 0x101b2c);
          front(g, left + 0.18, frontEdge, 0.64, low + 12, high - 11, light, kind === 'room' ? 0.42 : 0.18);
        }
        front(g, left, frontEdge, 1, high - 4, high - 2, 0x637b97);
      }
      if (!occupied.some(item => item.x === x + 1 && item.y === y)) {
        side(g, right, back, 1, low, high, 0x26374d);
        if (!(level === 0 && entry.x === right && Math.abs(entry.y - y) < 0.5)) {
          side(g, right, back + 0.12, 0.76, low + 9, high - 8, 0x101b2c);
          side(g, right, back + 0.18, 0.64, low + 12, high - 11, light, kind === 'room' ? 0.30 : 0.15);
        }
        side(g, right, back, 1, high - 4, high - 2, 0x728aa6);
      }
      polygon(g, top(left, back, 1, 1, high), 0x344256);
    }
  }
}

export type TowerFixture = 'lift' | 'stairs';

export function drawTowerFixture(g: Graphics, { x, y }: Point, kind: TowerFixture) {
  if (kind === 'lift') {
    box(g, x - 0.26, y - 0.25, 0.52, 0.48, 3, 27, [0x65788f, 0x273c51, 0x405771]);
    front(g, x - 0.20, y + 0.232, 0.40, 3, 22, 0x83a6b0);
    front(g, x - 0.16, y + 0.235, 0.32, 4, 20, 0x304b60);
    front(g, x - 0.013, y + 0.238, 0.026, 4, 20, 0xa2c8ce);
    front(g, x - 0.11, y + 0.237, 0.22, 23, 25, 0x76f2cf);
    return;
  }
  const left = x - 0.28;
  const back = y - 0.37;
  for (let step = 0; step < 6; step++) {
    box(g, left, back + step * 0.12, 0.56, 0.12, 3, 20 - step * 2.8,
      [step % 2 ? 0x687e96 : 0x7d91a4, 0x34495f, 0x435c72]);
  }
  for (const edge of [left, left + 0.56]) {
    line(g, iso(edge, back, 25), iso(edge, back + 0.72, 10), 0xebb97b, 1, 1.4);
    line(g, iso(edge, back, 20), iso(edge, back, 25), 0x9eb0c1);
    line(g, iso(edge, back + 0.72, 4), iso(edge, back + 0.72, 10), 0x9eb0c1);
  }
}

export function glow(g: Graphics, x: number, y: number, radius: number, color: number, alpha = 0.1) {
  for (let layer = 3; layer > 0; layer--) {
    g.fillStyle(color, alpha / layer).fillEllipse(x, y, radius * layer * 0.66, radius * layer * 0.28);
  }
}

export function drawInteriorWork(g: Graphics, room: Point, phase: number) {
  const opacity = Math.min(1, phase * 7, (1 - phase) * 5);
  for (let i = 0; i < 10; i++) {
    const age = phase * 2.2 - i * 0.14;
    if (age <= 0 || age >= 1) continue;
    const origin = iso(room.x + (i % 3 - 1) * 0.17, room.y + (i % 4 - 1.5) * 0.13, 6);
    const x = origin.x + (i % 2 ? 11 : -11) * age;
    const y = origin.y - age * 12;
    const alpha = opacity * Math.sin(age * Math.PI) * 0.47;
    const size = 8 + age * 20;
    g.fillStyle(0x9ca6aa, alpha).fillEllipse(x, y, size, size * 0.68);
    g.fillStyle(0xd0cec1, alpha * 0.8).fillEllipse(x - 2, y - 2, size * 0.68, size * 0.52);
  }

  for (const [index, offset] of [-0.17, 0.17].entries()) {
    const swing = phase * Math.PI * 8 + index * 2.3;
    const angle = -Math.PI / 2 + Math.sin(swing) * 0.85;
    const origin = iso(room.x + offset, room.y, 13 + Math.cos(swing) * 3);
    const tip = { x: origin.x + Math.cos(angle) * 9, y: origin.y + Math.sin(angle) * 9 };
    const cross = (distance: number) => ({ x: tip.x - Math.sin(angle) * distance, y: tip.y + Math.cos(angle) * distance });
    line(g, origin, tip, 0x18283a, opacity, 4);
    line(g, origin, tip, index === 0 ? 0xc98e59 : 0x6cd6c7, opacity, 2);
    if (index === 0) {
      line(g, cross(-4), cross(4), 0x26374a, opacity, 4.5);
      line(g, cross(-3.3), cross(3.3), 0xdae2e4, opacity, 2.5);
    } else {
      line(g, tip, { x: tip.x + Math.cos(angle) * 4, y: tip.y + Math.sin(angle) * 4 }, 0xdae2e4, opacity, 1.6);
    }
    const impact = Math.max(0, Math.sin(swing) - 0.84) / 0.16;
    for (const dx of [-5, 0, 5]) {
      line(g, { x: origin.x + dx * 0.45, y: origin.y - 1 }, { x: origin.x + dx, y: origin.y - 5 },
        0xffc880, opacity * impact, 1.1);
    }
  }
}

function lamp(g: Graphics, x: number, y: number) {
  const base = iso(x, y);
  const light = iso(x, y, 35);
  glow(g, base.x, base.y + 2, 35, 0x7affdb);
  box(g, x - 0.07, y - 0.07, 0.14, 0.14, 0, 4, [0x52667c, 0x242f42, 0x364861]);
  line(g, iso(x, y, 4), light, 0x4c6981, 1, 3);
  line(g, light, { x: light.x + 7, y: light.y }, 0x71949c, 1, 3);
  glow(g, light.x + 6, light.y + 3, 10, 0x74ffe0, 0.18);
  g.fillStyle(0xc5ffec).fillRect(light.x + 2, light.y + 1, 7, 2);
}

function utility(g: Graphics, x: number, y: number) {
  box(g, x, y, 0.42, 0.41, 0, 13, [0x49566d, 0x252f48, 0x344762]);
  const p = iso(x + 0.21, y + 0.21, 14);
  g.fillStyle(0x26354d).fillEllipse(p.x, p.y, 20, 10);
  g.lineStyle(1, 0x647384).strokeEllipse(p.x, p.y, 17, 7);
  line(g, { x: p.x - 6, y: p.y - 2 }, { x: p.x + 6, y: p.y + 2 }, 0x647384);
  front(g, x + 0.06, y + 0.411, 0.12, 4, 6, 0xf3a164);
}

export function drawPlatform(g: Graphics, width = 7, depth = 7) {
  box(g, -0.5, -0.5, width, depth, -34, 0, [0x283244, 0x131b2f, 0x192139]);
  front(g, -0.5, depth - 0.5, width, -5, -3, 0x66728c, 0.68);
  side(g, width - 0.5, -0.5, depth, -5, -3, 0x7f91ac, 0.78);
  front(g, -0.47, depth - 0.5, width - 0.08, -30, -28, 0x253550);
  side(g, width - 0.5, -0.47, depth - 0.08, -30, -28, 0x2a3656);

  for (let x = 0; x < 7; x++) {
    for (let y = 0; y < 7; y++) {
      const street = x === 0 || y === 0 || x === width - 1 || y === depth - 1;
      const shade = (x * 7 + y * 3) % 4;
      const shades = street ? [0x343e4c, 0x394252, 0x333e4d, 0x354050] : [0x384454, 0x394656, 0x374354, 0x394453];
      const tile = top(x - 0.5, y - 0.5, 1, 1, 0);
      polygon(g, tile, shades[shade]);
      g.lineStyle(1, 0x192638, street ? 0.46 : 0.2).strokePoints(tile, true);

      for (let fleck = 0; fleck < 7; fleck++) {
        const u = ((x * 13 + y * 11 + fleck * 17) % 29) / 34 - 0.42;
        const v = ((x * 17 + y * 7 + fleck * 11) % 31) / 36 - 0.43;
        const speck = iso(x + u, y + v);
        g.fillStyle(fleck % 2 ? 0x607492 : 0x121c32, 0.2).fillRect(speck.x, speck.y, 2 + fleck % 4, 1);
      }

      if (street) {
        const dx = y === 0 || y === depth - 1 ? 0.25 : 0;
        const dy = dx ? 0 : 0.25;
        line(g, iso(x - dx, y - dy), iso(x + dx, y + dy), 0x72829b, 0.55, 2);
      }
    }

    front(g, x - 0.31, depth - 0.499, 0.56, -19, -11, 0x0d1528);
    side(g, width - 0.499, x - 0.31, 0.56, -19, -11, 0x101829);
    front(g, x - 0.22, depth - 0.498, 0.21, -16, -14, x % 2 ? 0x667bd5 : 0x54dbc6);
    side(g, width - 0.498, x - 0.22, 0.21, -16, -14, x % 2 ? 0x54dbc6 : 0x667bd5);
  }

  for (let stripe = 0; stripe < 5; stripe++) {
    polygon(g, top(5.58 + stripe * 0.164, 0.25, 0.09, 0.37, 0), 0xa2c8ce, 0.64);
  }
  const gate = iso(6, 0);
  glow(g, gate.x, gate.y, 48, 0x48f5cc, 0.12);
  g.lineStyle(2, 0x63d9c6, 0.74).strokePoints(top(5.68, -0.31, 0.64, 0.59, 0), true);

  lamp(g, 0.06, 1.94);
  lamp(g, 1.94, 0.06);
  lamp(g, 5.86, 0.55);
  lamp(g, 6.14, 4.26);
  lamp(g, 0.18, 5.73);
  utility(g, -0.28, 0.1);
  for (const [x, y] of [[0.08, 3.18], [3.2, 0.12], [5.26, 6.05]]) {
    box(g, x - 0.24, y - 0.09, 0.48, 0.18, 0, 7, [0x54645d, 0x354147, 0x444f57]);
    box(g, x - 0.21, y - 0.065, 0.42, 0.13, 7, 9, [0x263e3a, 0x384e49, 0x314b47]);
    for (let i = 0; i < 4; i++) {
      const p = iso(x - 0.16 + i * 0.1, y, 11 + i % 2 * 2);
      g.fillStyle(i % 2 ? 0x668379 : 0x4f706b).fillRect(p.x - 2, p.y - 3, 4, 5);
    }
  }
}

export function drawCellOutline(g: Graphics, x: number, y: number, color: number, alpha: number) {
  const tile = top(x - 0.46, y - 0.46, 0.92, 0.92, 1);
  polygon(g, tile, color, alpha * 0.15);
  g.lineStyle(2, color, alpha).strokePoints(tile, true);
}
