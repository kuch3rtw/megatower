import { project } from './camera';
import type { Room } from './layout';

type Brush = CanvasRenderingContext2D;

function light(c: Brush, x: number, y: number, r: number, tint: string, aspect = 1) {
  c.save();
  c.translate(x, y);
  c.scale(1, aspect);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, tint);
  g.addColorStop(1, tint.slice(0, 7) + '00');
  c.fillStyle = g;
  c.fillRect(-r, -r, r * 2, r * 2);
  c.restore();
}

// Front faces of the suspended floor, in the same 2:1 projection as the tiles.
export function foundation(c: Brush, room: Room) {
  const { columns, rows } = room;
  for (const left of [true, false]) {
    const n = left ? columns : rows;
    c.save();
    c.translate(...project(room, left ? 0 : columns, rows));
    c.transform(1, left ? 0.5 : -0.5, 0, 1, 0, 0);
    for (let i = 0; i < n; i++) {
      const x = i * 128;
      c.fillStyle = '#061322';
      c.fillRect(x, 14, 129, 65);
      c.fillStyle = left ? '#203344' : '#132839';
      c.fillRect(x + 3, 28, 122, 43);
      c.fillStyle = '#071422';
      c.fillRect(x + 9, 32, 110, 31);
      c.fillStyle = left ? '#506072' : '#364d5d';
      for (const h of [32, 43, 54]) c.fillRect(x + 20, h, 88, 3);
      c.fillStyle = '#425970';
      c.fillRect(x + 3, 24, 122, 3);
      c.fillStyle = '#92a6ac';
      c.fillRect(x + 6, 64, 5, 4);
      c.fillRect(x + 117, 64, 5, 4);
      if (i % 2 === 0) {
        const gold = i % 4 === 0;
        light(c, x + 64, 44, 74, gold ? '#ff8b3859' : '#00e4fa45', 0.65);
        c.fillStyle = gold ? '#ffce87' : '#65f0f8';
        c.fillRect(x + 31, 41, 66, 6);
      }
    }
    c.restore();
  }
}

export function floorLight(c: Brush, room: Room) {
  const { columns, rows } = room;
  c.save();
  c.beginPath();
  for (const [x, y] of [
    [0, 0],
    [columns, 0],
    [columns, rows],
    [0, rows],
  ])
    c.lineTo(...project(room, x, y));
  c.clip();
  c.fillStyle = '#07172f93';
  c.fillRect(0, 0, c.canvas.width, c.canvas.height);
  c.globalCompositeOperation = 'screen';
  light(c, ...project(room, 3, 1.3), 715, '#52bfc484', 0.5);
  light(c, ...project(room, 3.8, 5.2), 660, '#ff934773', 0.52);
  light(c, ...project(room, 7.3, 1.6), 235, '#f3463845', 0.62);
  for (let y = 2.5; y < rows; y += 3) {
    light(c, ...project(room, 0.7, y), 235, '#ff702a91', 0.58);
  }
  c.restore();
}

export function nightWalls(c: Brush, room: Room) {
  const [u, v] = project(room, 0, 0);
  c.save();
  c.translate(u, v);
  // Shade both tiled walls before adding the light fixtures.
  for (const side of [-1, 1]) {
    const length = 128 * (side === 1 ? room.columns : room.rows);
    c.save();
    c.transform(side, 0.5, 0, 1, 0, 0);
    const shade = c.createLinearGradient(0, -470, 0, 0);
    shade.addColorStop(0, '#0c1829bc');
    shade.addColorStop(0.4, side === 1 ? '#152b4188' : '#0d1d399c');
    shade.addColorStop(1, '#08132ac4');
    c.fillStyle = shade;
    c.fillRect(0, -470, length, 470);
    c.fillStyle = '#101e2d';
    c.fillRect(0, -464, length, 18);
    c.fillStyle = '#496273';
    c.fillRect(0, -464, length, 3);
    if (side === -1) {
      // Reflections of the opposite towers in the street windows.
      for (const i of [3, 4, 8, 9]) {
        if (i >= room.rows) continue;
        const x = i * 128 + 12;
        light(c, x + 48, -241, 113, '#1197de55', 1.45);
        for (let k = 0; k < 8; k++) {
          c.fillStyle = k % 3 === 0 ? '#ffe6adbc' : '#76e7ffad';
          c.fillRect(x + 8 + (k % 2) * 37, -302 + 14 * k, k % 2 ? 7 : 13, 4);
        }
        c.fillStyle = '#90e7ff8f';
        c.fillRect(x, -192, 101, 3);
      }
    }
    const warm = side === -1;
    for (let x = 14; x < length; x += 128) {
      c.fillStyle = warm ? '#ff9b46' : '#78e9f4';
      c.fillRect(x, -451, 101, 4);
      light(c, x + 50, -425, 128, warm ? '#ff662d57' : '#38d9ff54', 0.7);
    }
    c.restore();
  }
  // Enamel lightbox over the pass. It stays attached to the wall in edit mode.
  c.transform(1, 0.5, 0, 1, 0, 0);
  c.translate(490, -426);
  light(c, 166, 68, 295, '#ff5b235e', 0.61);
  c.fillStyle = '#041420';
  c.fillRect(0, 0, 348, 111);
  c.fillStyle = '#8c301d';
  c.fillRect(6, 5, 336, 98);
  c.fillStyle = '#df451f';
  c.fillRect(9, 8, 330, 92);
  c.strokeStyle = '#ffcb74';
  c.lineWidth = 2;
  c.strokeRect(15, 14, 318, 80);
  c.fillStyle = '#ffefd5';
  c.font = '900 48px system-ui, sans-serif';
  c.fillText('KOMACHI', 92, 70, 226);
  c.beginPath();
  c.arc(53, 53, 24, 0, Math.PI);
  c.fill();
  c.strokeStyle = '#ffefd5';
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(41, 81);
  c.lineTo(65, 81);
  for (const x of [40, 52, 64]) {
    c.moveTo(x, 46);
    c.bezierCurveTo(x + 10, 37, x - 9, 36, x + 3, 26);
  }
  c.stroke();
  c.restore();
}

export function lanternLight(c: Brush, u: number, v: number) {
  c.save();
  c.globalCompositeOperation = 'screen';
  light(c, u, v - 382, 180, '#ff5a0ab5');
  light(c, u, v - 380, 58, '#ffb03db9');
  c.restore();
}

// A small lacquer tray on the centre strip between the place settings.
export function condiments(c: Brush, room: Room, x: number, y: number, angle: number) {
  const horizontal = angle === 90 || angle === 270;
  c.save();
  c.shadowColor = 'transparent';
  c.translate(...project(room, x - (horizontal ? 0.62 : 0), y - (horizontal ? 0 : 0.62), 1.19));
  if (horizontal) c.scale(-1, 1);
  c.save();
  c.scale(1, 0.5);
  light(c, 6, 6, 69, '#1c0c04db');
  c.rotate(-Math.PI / 4);
  c.fillStyle = '#241e22';
  c.fillRect(-47, -17, 94, 44);
  c.fillStyle = '#a43821';
  c.fillRect(-47, -23, 94, 44);
  c.fillStyle = '#332322';
  c.fillRect(-43, -19, 86, 36);
  c.restore();
  function jar(x: number, y: number, r: number, h: number, ink: string, edge: string) {
    const glass = c.createLinearGradient(x - r, 0, x + r, 0);
    glass.addColorStop(0, ink);
    glass.addColorStop(0.28, edge);
    glass.addColorStop(0.56, ink);
    glass.addColorStop(1, '#0e1720');
    c.fillStyle = glass;
    c.fillRect(x - r, y - h, r * 2, h);
    for (const dy of [0, -h]) {
      if (dy) c.fillStyle = edge;
      c.beginPath();
      c.ellipse(x, y + dy, r, r * 0.49, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
  jar(17, -9, 12, 32, '#1b4549', '#77b6a7');
  for (let i = 0; i < 7; i++) {
    c.strokeStyle = i % 3 ? '#ffc07c' : '#ad562f';
    c.lineWidth = 2.8;
    c.beginPath();
    c.moveTo(11 + 2 * i, -39 + (i % 3));
    c.lineTo(6 + 3.8 * i, -69 + (i % 3) * 3);
    c.stroke();
  }
  jar(-2, 1, 10, 26, '#2c1719', '#93503a');
  jar(-2, -24, 7, 9, '#932612', '#ff783e');
  jar(-19, 10, 9, 15, '#711f14', '#ea5126');
  jar(-19, -5, 9, 4, '#21202b', '#676073');
  c.restore();
}
