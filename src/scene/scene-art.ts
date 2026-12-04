import type Phaser from 'phaser';

export type Graphics = Phaser.GameObjects.Graphics;
export type Point = { x: number; y: number };

export const sceneWidth = 960;
export const sceneHeight = 660;
const tileWidth = 49;
const tileHeight = 24;
const originX = sceneWidth / 2;
const originY = 119;

export function iso(x: number, y: number, z = 0): Point {
  return { x: originX + (x - y) * tileWidth, y: originY + (x + y) * tileHeight - z };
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

export function glow(g: Graphics, x: number, y: number, radius: number, color: number, alpha = 0.1) {
  for (let layer = 3; layer > 0; layer--) {
    g.fillStyle(color, alpha / layer).fillEllipse(x, y, radius * layer * 0.66, radius * layer * 0.28);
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

export function drawPlatform(g: Graphics) {
  box(g, -0.5, -0.5, 7, 7, -34, 0, [0x283244, 0x131b2f, 0x192139]);
  front(g, -0.5, 6.5, 7, -5, -3, 0x66728c, 0.68);
  side(g, 6.5, -0.5, 7, -5, -3, 0x7f91ac, 0.78);
  front(g, -0.47, 6.5, 6.92, -30, -28, 0x253550);
  side(g, 6.5, -0.47, 6.92, -30, -28, 0x2a3656);

  for (let x = 0; x < 7; x++) {
    for (let y = 0; y < 7; y++) {
      const street = x === 0 || y === 0 || x === 6 || y === 6;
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
        const dx = y === 0 || y === 6 ? 0.25 : 0;
        const dy = dx ? 0 : 0.25;
        line(g, iso(x - dx, y - dy), iso(x + dx, y + dy), 0x72829b, 0.55, 2);
      }
    }

    front(g, x - 0.31, 6.501, 0.56, -19, -11, 0x0d1528);
    side(g, 6.501, x - 0.31, 0.56, -19, -11, 0x101829);
    front(g, x - 0.22, 6.502, 0.21, -16, -14, x % 2 ? 0x667bd5 : 0x54dbc6);
    side(g, 6.502, x - 0.22, 0.21, -16, -14, x % 2 ? 0x54dbc6 : 0x667bd5);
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
