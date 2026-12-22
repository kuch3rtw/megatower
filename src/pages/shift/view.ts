import { bridge, passingTrain } from './transit';
import { paintSkyline } from '../../shared/lib/skyline';
import { RoomCamera } from './camera';
import { hitsCase, readerPost, vaultFloor, vaultProp } from './vaultTap';
import { makeWorkshop } from './workshop';
import { floorExample, type Hint } from './guide';
import { visibilityDistance } from './cone';
import { PatrolPreview } from './preview';
import { makeFigures } from './figures';
import { badgeOffset } from './motion';
import { makeCutaway, propOpacity, revealRen } from './occlusion';
import {
  project,
  roomWidth,
  roomHeight,
  centerU,
  ladderOrigin,
  hitsRack,
  hitsCart,
  hitsComputer,
} from './projection';
import {
  clear,
  diagnosticDuration,
  firstCell,
  sensorRadius,
  lastCell,
  fixed,
  relay,
  relayDepth,
  relaySwitch,
  beamRadius,
  dist,
  Game,
  seconds,
  items,
  names,
  pt,
  otherSide,
  obstacles,
  type Item,
  type Point,
} from './game';

const images = import.meta.glob<string>('../../../art/shift/*.{webp,png}', {
  eager: true,
  import: 'default',
});
const art: Record<string, HTMLImageElement> = {};
const dimmed: Record<string, HTMLCanvasElement> = {};
let standby = false,
  spriteActors = false;
const canvas = document.querySelector('canvas')!,
  c = canvas.getContext('2d')!;
const mint = '#7ff5dc',
  amber = '#ffca76',
  red = '#ff765d';
const full = (p: Point, z = 0) => ({ ...p, z });
const world = (p: Point, z = 0) => project(full(p, z));
const bayCenter = { x: 1.7, y: 6.65, z: 2.1 - relayDepth };
const height = {
  rail: 1.07,
  tunnel: 0.72,
  case: 1.55,
  locker: 2.33,
  radio: 1.44,
  cart: 1.68,
  light: 1.85,
  computer: 1.46,
  door: 1.78,
  barrel: 1.12,
  service: 0.07,
  lift: 0.1,
};
export const camera = new RoomCamera();
const stage = document.getElementById('stage')!;
let actors: NonNullable<Awaited<ReturnType<typeof makeFigures>>>;
const city = document.createElement('canvas');
const backdrop = document.createElement('canvas');
let displaySize = '',
  backgroundKey = '',
  coneKey = '';

// Depth is measured along the camera axis. The room stores 16 steps per
// unit from 32, each prop stores 64 steps per unit relative to its foot.
let roomDepth: Uint8ClampedArray;
let cutaway: ReturnType<typeof makeCutaway>;
type Prop = 'gate' | 'case' | 'cart';
const props = new Map<Prop, ReturnType<typeof prepareProp>>();
function prepareProp(id: Prop) {
  const { width: w, height: h } = art[id];
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const stencil = document.createElement('canvas');
  stencil.width = w;
  stencil.height = h;
  const cut = stencil.getContext('2d')!;
  cut.drawImage(art[id + 'Depth'], 0, 0);
  delete art[id + 'Depth'];
  const bytes = cut.getImageData(0, 0, w, h).data;
  const mask = cut.createImageData(w, h);
  // Blender's portrait AUTO fit uses the vertical sensor. Only the cart
  // was rendered with the horizontal fit of the room camera.
  const scale = id === 'cart' ? 1 : w / h,
    pivot = h / 2 + (96 * Math.sqrt(1.5)) / scale;
  let key = '';
  // Reuse the prop depth and its current wall mask for picking. No GPU
  // readback on tap, and no invisible rectangle across the open entrance.
  function contains(tap: Point, foot: Point) {
    const s = camera.s * scale;
    const x = Math.floor((tap.x - foot.x) / s + w / 2);
    const y = Math.floor((tap.y - foot.y) / s + pivot);
    if (!key || x < 0 || x >= w || y < 0 || y >= h) return false;
    const i = (y * w + x) * 4;
    return bytes[i] !== 255 && !mask.data[i + 3];
  }
  function draw(p: Point, z: number, size: number) {
    const origin = world(p, z),
      ratio = size * scale;
    const frame = [origin.u, origin.v, z, size, standby].join('/');
    if (frame !== key) {
      key = frame;
      ctx.clearRect(0, 0, w, h);
      if (id === 'cart') {
        ctx.save();
        ctx.translate(w / 2, pivot);
        ctx.scale(1, 0.5);
        const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 124);
        shade.addColorStop(0, '#04080bcc');
        shade.addColorStop(1, '#04080b00');
        ctx.fillStyle = shade;
        ctx.fillRect(-124, -124, 248, 248);
        ctx.restore();
      }
      ctx.drawImage(standby ? dimmed[id] : art[id], 0, 0);
      for (let y = 0; y < h; y++) {
        const row = Math.round(origin.v + (y - pivot) * ratio) * roomWidth;
        for (let x = 0, i = y * w * 4; x < w; x++, i += 4) {
          const sample = bytes[i];
          if (sample === 255 && id !== 'cart') continue;
          const local = sample === 255 ? (y - pivot) / 78.38 : (sample - 192) / 64;
          const sceneZ = 32 + roomDepth[row + Math.round(origin.u + (x - w / 2) * ratio)] / 16;
          mask.data[i + 3] = sceneZ + 0.065 < origin.depth + local * size ? 255 : 0;
        }
      }
      cut.putImageData(mask, 0, 0);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.drawImage(stencil, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
    }
    const a = screen(p, z),
      s = camera.s * ratio;
    c.drawImage(canvas, a.x - w * 0.5 * s, a.y - pivot * s, w * s, h * s);
  }
  return { draw, contains };
}
function inFrontOfRail(p: Point) {
  const { w, h, x, y, s } = camera;
  const u = Math.floor((p.x - w / 2 - x) / s + centerU),
    v = Math.floor((p.y - h / 2 - y) / s + camera.pivotV);
  const center = world(pt(0, 5.5));
  const dz = center.depth - (32 + roomDepth[v * roomWidth + u] / 16),
    dv = v - center.v;
  return (
    dv / 384 - (u - center.u) / 192 + Math.sqrt(3 / 8) * dz > 0 &&
    0.5 * dz - (Math.sqrt(3 / 8) * dv) / 96 > 0.04
  );
}
async function loadArt(fallback: boolean) {
  await Promise.all(
    Object.entries(images).map(async ([file, src]) => {
      if (/\/(ren|guard)\d+\.webp$/.test(file) !== fallback) return;
      const img = new Image();
      img.src = src;
      await img.decode();
      art[file.split('/').pop()!.split('.')[0]] = img;
    }),
  );
}
export async function preload() {
  await loadArt(false);
  // Tint mobile props once, keeping the per-frame cart and rail masks cheap.
  for (const id of ['cart', 'gate', 'case', 'platform', 'railing', 'barrel']) {
    const sheet = (dimmed[id] = document.createElement('canvas'));
    sheet.width = art[id].width;
    sheet.height = art[id].height;
    const ctx = sheet.getContext('2d')!;
    ctx.drawImage(art[id], 0, 0);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = '#061d4277';
    ctx.fillRect(0, 0, sheet.width, sheet.height);
  }
  const readDepth = (name: string, u = 0, v = 0) => {
    const image = art[name];
    const { width, height } = image;
    const tmp = document.createElement('canvas');
    tmp.width = width;
    tmp.height = height;
    const d = tmp.getContext('2d', { willReadFrequently: true })!;
    d.drawImage(image, 0, 0);
    const bytes = d.getImageData(0, 0, width, height).data;
    const pixels = new Uint8ClampedArray(width * height);
    for (let i = 0; i < pixels.length; i++) pixels[i] = bytes[4 * i];
    tmp.width = 0;
    delete art[name];
    return { u, v, width, height, pixels };
  };
  const room = readDepth('depth'),
    offset = ladderOrigin(bayCenter);
  const ladder = readDepth('ladderDepth', offset.u, offset.v);
  const mask = room.pixels;
  roomDepth = mask;
  cutaway = makeCutaway(mask);
  for (const id of ['cart', 'case', 'gate'] as const) props.set(id, prepareProp(id));
  prepareFloor(mask);
  prepareSensors();
  const live = await makeFigures(room, ladder).catch((e) => {
    console.warn(e);
    return undefined;
  });
  if (live) actors = live;
  else {
    const [{ makeCast }] = await Promise.all([import('./cast'), loadArt(true)]);
    actors = makeCast(art, room, ladder);
    spriteActors = true;
  }
  resize();
}
export function resize() {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  const frame = stage.getBoundingClientRect();
  if (!w || !h || !frame.width || !frame.height) return;
  camera.fit(w, h, frame);
  const dpi = Math.min(devicePixelRatio, 2.5, Math.sqrt(1800000 / Math.max(1, w * h)));
  const sizeKey = [w, h, dpi].join(',');
  if (displaySize === sizeKey) return;
  displaySize = sizeKey;
  backgroundKey = '';
  canvas.width = w * dpi;
  canvas.height = h * dpi;
  c.setTransform(dpi, 0, 0, dpi, 0, 0);
  backdrop.width = canvas.width;
  backdrop.height = canvas.height;
  backdrop.getContext('2d')!.setTransform(dpi, 0, 0, dpi, 0, 0);
  paintSkyline(city, w, h, dpi);
  bridge(city.getContext('2d')!, w, h);
}
export function screen(p: Point, z = 0) {
  const { w, h, s, x, y } = camera,
    { u, v } = world(p, z);
  return pt(w / 2 + x + (u - centerU) * s, h / 2 + y + (v - camera.pivotV) * s);
}
export function floor(p: Point, z = 0) {
  const { w, h, s, x, y } = camera;
  const u = ((p.x - w / 2 - x) / s + centerU - roomWidth / 2) / 96,
    v = ((p.y - h / 2 - y) / s + camera.pivotV - roomHeight / 2 - (1.45 - z) * 96 * Math.sqrt(1.5)) / 48;
  // Exact half cells (rail, gate and lift) can land a few ulps either side after zoom.
  return pt(Math.round(3.5 + (u + v) / 2 + 1e-9), Math.round(3 + (v - u) / 2 + 1e-9));
}
// The visible strips also act as touch targets, including the two posts
// of the lift and handles offset from the centre of their object.
const strips: { id: Item; a: Point; b: Point }[] = [];
function stripDistance(p: Point, a: Point, b: Point) {
  const x = b.x - a.x,
    y = b.y - a.y;
  const t = Math.min(1, Math.max(0, ((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y || 1)));
  return Math.hypot(p.x - a.x - x * t, p.y - a.y - y * t);
}
const tags = new Map<Item, { x: number; y: number; half: number }>();
function markerHeight(g: Game, id: Item) {
  if (id === 'lift') return height.lift + g.platformHeight;
  return id === 'case' && g.parcel.kind === 'floor' ? 0.39 : height[id];
}
const reader = () => screen(readerPost, 1.55);
// Same scale and local axes as the character shader. Leave a generous
// touch radius for the guard's sway and for the smaller sprite fallback.
function badgePoint(p: Point, heading: number, check = 0) {
  const [x, y, z] = badgeOffset(check);
  const c = Math.cos(heading),
    s = Math.sin(heading);
  return screen(pt(p.x + (c * x + s * y) * 0.0119, p.y + (c * y - s * x) * 0.0119), z * 0.0119);
}
export function hitsCard(g: Game, p: Point) {
  if (
    !g.started ||
    g.hidden ||
    g.transit ||
    !g.warehouseControls ||
    g.hasCard ||
    !g.caseProtected ||
    g.doorLocked ||
    dist(g.guard, g.pos) > 2.6
  )
    return false;
  const badge = badgePoint(g.guard, g.heading, g.cardCheck);
  if (!g.canPrepareTheft && !g.cardCheck && vaultFloor(g, floor(p))) return false;
  const radius = Math.max(14, 58 * camera.s);
  return (
    dist(p, badge) < radius ||
    (g.canPrepareTheft && dist(p, screen(g.guard, 1.42)) < Math.max(12, 72 * camera.s)) ||
    (g.cardCheck > 0 && dist(p, reader()) < radius)
  );
}
export function hit(g: Game, p: Point, magnet = false, drag = false) {
  if (!g.warehouseControls) return;
  const cell = floor(p);
  const walking = !magnet && vaultFloor(g, cell);
  const gate = gatePose(g);
  // The closed panel and the dispatch desk project over vault cells.
  // Keep the centres walkable even when the camera is zoomed out.
  const floorDistance = walking ? dist(p, screen(cell)) / camera.s : Infinity;
  if (gate.settled && (g.open || floorDistance >= 18) && props.get('gate')?.contains(p, screen(gate.pos)))
    return 'door';
  if (hitsCase(g, p, screen, camera.s)) return 'case';
  if (!walking && g.canScanCard && dist(p, reader()) < Math.max(9, 42 * camera.s)) return 'door';
  let winner: Item | undefined,
    best = Infinity;
  for (const id of items) {
    if (id === 'door' && !magnet) continue;
    if ((!g.canPickUp && id === 'case') || (magnet && !['case', 'door', 'cart'].includes(id))) continue;
    if ((id === 'service' && !g.canService) || (id === 'barrel' && !g.canShiftBarrel)) continue;
    const tag = tags.get(id);
    if (id === 'computer' && floorDistance < 13) continue;
    if (tag && Math.abs(tag.x - p.x) < tag.half && Math.abs(tag.y - p.y) < 13) return id;
    if (id === 'computer') {
      if (hitsComputer(p, screen(fixed.computer), camera.s)) return id;
      continue;
    }
    if (walking || id === 'door') continue;
    if (id === 'cart') {
      const base = screen(g.cart);
      if (hitsCart(p, base, camera.s, magnet || drag)) {
        // The chassis occupies its own blocked cell even when the lift
        // stack overlaps it. Do not extend that exception to the load.
        if ((cell.x === g.cart.x && cell.y === g.cart.y) || !inFrontOfRail(p)) return id;
      }
      continue;
    }
    if (id === 'tunnel') {
      // The lit lintel and the rollers belong to one physical target in every light state.
      if (hitsRack(p, screen(fixed.tunnel), camera.s) && !winner) winner = id;
      continue;
    }
    for (const strip of strips) {
      if (strip.id !== id) continue;
      const gap = stripDistance(p, strip.a, strip.b);
      // Padding around the right lift lamp otherwise covers the rack sill and
      // its approach on small phones, especially when carrying the case.
      const besideRack = id === 'lift' && strip.a.x > screen(fixed.lift).x;
      const radius = besideRack ? 18 * camera.s : Math.max(9, 18 * camera.s);
      if (gap < radius && gap < best) {
        winner = id;
        best = gap;
      }
    }
    if (id === 'rail') {
      const d = dist(p, passageMarker(id));
      if (d < Math.max(14, 68 * camera.s) && d < best) {
        winner = id;
        best = d;
      }
      continue;
    }
    const a = screen(g.at(id), markerHeight(g, id)),
      b = screen(g.at(id), id === 'lift' ? g.platformHeight : 0);
    // Include the breaker's casing down to its base, leaving the adjacent floor free.
    if (id === 'light') {
      const half = Math.max(22, 86 * camera.s);
      if (
        Math.abs(p.x - b.x) <= half &&
        p.y >= a.y - 12 * camera.s - 5 &&
        p.y <= b.y + Math.max(4, 32 * camera.s)
      )
        return id;
    }
    const d = dist(a, p);
    const center = pt(a.x, (a.y + b.y) * 0.5);
    const inner = Math.hypot(center.x - p.x, (center.y - p.y) * 0.72);
    const radius = id === 'lift' ? 17 : Math.max(14, 75 * camera.s);
    const score = Math.min(d, inner + 3);
    if (id === 'locker' && dist(p, screen(pt(0.59, 3.79), 1.16)) < Math.max(11, 26 * camera.s)) return id;
    if (score < radius && score < best) {
      winner = id;
      best = score;
    }
  }
  return walking ? vaultProp(g, p, screen, camera.s) : winner;
}
function line(a: Point, b: Point, color: string, w = 1.5, ctx = c) {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.stroke();
}
function dot(p: Point, r: number, col: string) {
  c.fillStyle = col;
  c.beginPath();
  c.arc(p.x, p.y, r, 0, Math.PI * 2);
  c.fill();
}
function glow(p: Point, r: number, color: string, ctx: CanvasRenderingContext2D = c) {
  const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, color.slice(0, 7) + '00');
  ctx.fillStyle = grad;
  ctx.fillRect(p.x - r, p.y - r, 2 * r, 2 * r);
}
function ring(p: Point, r: number, color: string, w = 1.6) {
  c.beginPath();
  c.ellipse(p.x, p.y, r, r * 0.5, 0, 0, Math.PI * 2);
  c.strokeStyle = color;
  c.lineWidth = w;
  c.stroke();
}
function label(p: Point, text: string, color: string, anchor?: Point) {
  c.font = '600 12px -apple-system, sans-serif';
  c.textAlign = 'center';
  const w = c.measureText(text).width + 18;
  const frame = camera.frame;
  const x = Math.max(frame.x + w / 2 + 2, Math.min(frame.x + frame.width - w / 2 - 2, p.x));
  const top = frame.y + 14,
    bottom = frame.y + frame.height - 14;
  let y = Math.max(top, Math.min(bottom, p.y));
  // A label is also a tap target. Move it to the nearest free row before
  // drawing its leader and registering the actual clickable rectangle.
  if (anchor) {
    const near = [...tags.values()].filter((t) => Math.abs(t.x - x) < t.half + w / 2 + 4);
    const free = (v: number) => v >= top && v <= bottom && near.every((t) => Math.abs(t.y - v) >= 28);
    if (!free(y)) {
      let delta = Infinity;
      for (const t of near) {
        for (const v of [t.y + 29, t.y - 29]) {
          if (Math.abs(v - p.y) < delta && free(v)) {
            delta = Math.abs(v - p.y);
            y = v;
          }
        }
      }
    }
    line(anchor, pt(x, y), color);
  }
  c.beginPath();
  c.roundRect(x - w / 2, y - 12, w, 24, 7);
  c.fillStyle = '#061521f5';
  c.fill();
  c.strokeStyle = color + 'ad';
  c.lineWidth = 1;
  c.stroke();
  c.fillStyle = color;
  c.fillText(text, x, y + 4);
  return { x, y, half: w / 2 };
}
function shield(p: Point) {
  c.save();
  c.translate(p.x, p.y);
  c.beginPath();
  c.moveTo(0, -6);
  c.lineTo(5, -4);
  c.quadraticCurveTo(6, 3, 0, 6);
  c.quadraticCurveTo(-6, 3, -5, -4);
  c.closePath();
  c.fillStyle = '#0a343c';
  c.fill();
  c.lineWidth = 1.5;
  c.strokeStyle = mint;
  c.stroke();
  c.restore();
}
function cartHints(g: Game, cart: Point) {
  if (g.cartRattle) {
    const t = 1 - (g.rattlePhase % 1);
    const handle = screen(cart, 1.66);
    glow(handle, (70 + 45 * t) * camera.s, '#ffb23891');
    for (let i = 0; i < 2; i++) {
      const radius = (0.5 * i + t) % 1;
      ring(handle, (39 + 76 * radius) * camera.s, '#ffcf83ad', 1.25);
    }
  }
  const dir = g.queued?.id === 'cart' ? g.queued.dir : 0;
  if (dir) {
    const a = screen(cart, 1.8),
      b = screen(pt(cart.x + dir, cart.y), 1.8);
    c.save();
    c.translate(b.x, b.y);
    c.rotate(Math.atan2(b.y - a.y, b.x - a.x));
    c.shadowColor = '#061521';
    c.shadowBlur = 4;
    line(pt(-dist(a, b) + 6, 0), pt(0, 0), mint, 2.6);
    for (const dy of [-1, 1]) line(pt(-7, dy * 5), pt(0, 0), mint, 2.6);
    c.restore();
  }
  if (!g.started || g.hidden || !g.optic || cart.x !== g.cart.x) return;
  if (g.coveredByCart(g.pos)) shield(screen(g.pos, 2.3));
  for (let x = firstCell; x <= lastCell; x++)
    for (let y = firstCell; y <= lastCell; y++) {
      const p = pt(x, y);
      if (clear(g, p) && dist(p, g.pos) > 0.6 && g.coveredByCart(p)) shield(screen(p));
    }
}
// Keep the sight cone on the floor, off the tops of the crates and the gate.
const cone = document.createElement('canvas'),
  floorMask = document.createElement('canvas');
function prepareFloor(mask: Uint8ClampedArray) {
  const w = (cone.width = floorMask.width = art.room.width / 2),
    h = (cone.height = floorMask.height = art.room.height / 2);
  const ctx = floorMask.getContext('2d')!,
    pixels = ctx.createImageData(w, h);
  const center = world(pt(0, 0));
  for (let i = 0; i < w * h; i++) {
    const v = Math.floor(i / w) * 2,
      u = (i % w) * 2;
    const dz = center.depth - (32 + mask[v * art.room.width + u] / 16);
    const height = dz * 0.5 - (Math.sqrt(3 / 8) * (v - center.v)) / 96;
    if (Math.abs(height) < 0.145) pixels.data[4 * i + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
  // The mobile deck is absent from the static depth pass.
  ctx.beginPath();
  for (const p of [pt(5.5, 5.5), pt(5.5, 8.5), pt(8.5, 8.5), pt(8.5, 5.5)]) {
    const { u, v } = world(p);
    ctx.lineTo(u / 2, v / 2);
  }
  ctx.fill();
}
function sightCone(g: Game) {
  const { w, h, x, y, s } = camera;
  const left = w / 2 + x - centerU * s,
    top = h / 2 + y - camera.pivotV * s;
  const key = [
    g.guard.x,
    g.guard.y,
    g.heading,
    g.spread,
    g.range,
    g.cart.x,
    g.barrel.x,
    g.quiet,
    g.open,
    g.mode === 'aim',
    s,
  ].join(',');
  if (key === coneKey) {
    c.drawImage(cone, left, top, roomWidth * s, roomHeight * s);
    return;
  }
  coneKey = key;
  const layer = cone.getContext('2d')!;
  layer.clearRect(0, 0, cone.width, cone.height);
  layer.save();
  layer.scale(0.5 / s, 0.5 / s);
  layer.translate(-left, -top);
  const a = screen(g.guard),
    r = g.range;
  layer.beginPath();
  layer.moveTo(a.x, a.y);
  const cover = obstacles(g, true);
  for (let i = -38; i <= 38; i++) {
    const h = g.heading + (g.spread * i) / 38;
    const dx = Math.sin(h),
      dy = Math.cos(h);
    const d = visibilityDistance(g, dx, dy, cover);
    const end = screen(pt(g.guard.x + d * dx, g.guard.y + d * dy));
    layer.lineTo(end.x, end.y);
  }
  layer.closePath();
  const high = g.mode === 'aim',
    color = high ? '#ff3e37' : '#ff994a';
  const grad = layer.createRadialGradient(a.x, a.y, 1, a.x, a.y, 135 * r * s);
  grad.addColorStop(0, color + 'a0');
  grad.addColorStop(1, color + '23');
  layer.fillStyle = grad;
  layer.fill();
  layer.strokeStyle = color + 'bf';
  layer.lineWidth = 1.2;
  layer.stroke();

  layer.restore();
  layer.globalCompositeOperation = 'destination-in';
  layer.drawImage(floorMask, 0, 0);
  layer.globalCompositeOperation = 'source-over';
  c.drawImage(cone, left, top, roomWidth * s, roomHeight * s);
}
// Leave room for the wall switch and the lift column at the ends of the aisle.
function relayPoint(p: Point, press = 0) {
  const end = p.y - 6;
  return pt(
    p.x + (1 - end) * (0.23 - 0.215 * p.x) + end * ((2 - p.x) * (0.225 - 0.044 * press) - 0.1 * p.x),
    p.y + 0.18 * (1 - end),
  );
}
function drawRoute(g: Game) {
  if (g.changingFloor || g.movingLift || g.waitingInside) return;
  const z = g.inRelay ? -relayDepth : 0;
  let prev = screen(g.inRelay ? relayPoint(g.pos) : g.pos, z);
  for (const q of g.route) {
    const now = screen(g.inRelay ? relayPoint(q) : q, z);
    c.setLineDash([3, 5]);
    line(prev, now, !g.inRelay && g.sees(q) ? red : mint, 2.4);
    c.setLineDash([]);
    prev = now;
  }
  if (g.transit?.id === 'tunnel') {
    const exit = g.transit.to;
    ring(screen(exit), 52 * camera.s, g.sees(exit) ? red : mint, 2);
    if (g.route.length === 1) return;
  }
  if (g.route.length) ring(prev, 52 * camera.s, mint);
}
const preview = new PatrolPreview();
function overlay(g: Game, aim: string, trail?: Point[]) {
  const s = camera.s;
  if (!g.departing && !g.checkingHatch && !g.searchingBelow) sightCone(g);
  if (trail) {
    for (let i = 1; i < trail.length; i++) line(screen(trail[i - 1]), screen(trail[i]), '#c5a8ffae', 3);
  }
  if (g.optic) {
    const next = preview.read(g);
    for (let i = 0; i < next.length; i++) {
      const p = screen(next[i]);
      dot(p, i % 4 === 0 ? 3 : 2, amber);
    }
    ring(screen(next.at(-1)!), 43 * s, amber);
    if (g.warehouseControls && !g.quiet)
      ring(screen(g.pos), 135 * s * (Math.round(g.pos.y) === 5 ? 3.3 : 1.75), '#65d7fa9c');
  }
  if (g.warehouseControls) drawRoute(g);
  if (aim === 'blink') {
    for (let x = firstCell; x <= lastCell; x++)
      for (let y = firstCell; y <= lastCell; y++) {
        const q = pt(x, y);
        if (g.canBlink(q)) {
          const a = screen(q);
          ring(a, s * 49, mint);
          dot(a, 3, mint);
        }
      }
  }
  if (g.pulse && g.time - g.pulse.t < 0.85) {
    const t = (g.time - g.pulse.t) / 0.85;
    c.globalAlpha = 1 - t;
    ring(screen(g.pulse.p), 135 * s * g.pulse.r * t, amber);
    c.globalAlpha = 1;
  }
}
function sprite(name: Prop, p: Point, z = 0, size = 1) {
  props.get(name)!.draw(p, z, size);
  if (name === 'case') {
    const { u, v, depth } = world(p, z + 0.6 * size);
    if (32 + roomDepth[Math.round(v) * roomWidth + Math.round(u)] / 16 >= depth - 0.16) {
      handleCase(p, z, size, z > 1 ? 1 : motion.cue('case'));
    }
  }
}

function ease(value: number) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}
// Lift off the seal first, then slide along the outside of the left wall.
function gatePose(g: Game) {
  const t = (g.time - g.doorChanged - 0.08) / 0.42;
  const travel = g.open ? t : 1 - t;
  return {
    pos: pt(2 - 1.18 * ease((travel - 0.16) / 0.84), 2.52 + 0.26 * ease(travel / 0.24)),
    settled: t >= 1,
  };
}
const between = (a: Point, b: Point, t: number) => pt(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
function passageMarker(id: 'rail' | 'tunnel') {
  return screen(id === 'rail' ? fixed.rail : pt(fixed.tunnel.x, fixed.tunnel.y + 0.54), height[id]);
}
function passageHint(g: Game, id: 'rail' | 'tunnel', selected: boolean) {
  const marker = passageMarker(id),
    origin = g.route.at(-1) ?? g.pos;
  const exit = otherSide(id, origin);
  const c0 = g.cargo ? amber : exit || selected ? mint : '#baf3ff';
  if (exit && (selected || !g.route.length)) {
    const end = screen(exit);
    c.setLineDash([3, 5]);
    // The rack marker is on the lintel. The actual crawl joins the two floor cells.
    line(id === 'tunnel' ? screen(origin) : marker, end, c0, 1.8);
    c.setLineDash([]);
    ring(end, 51 * camera.s, g.sees(exit) ? red : c0, 2);
  }
  if (g.optic && camera.contains(marker))
    tags.set(
      id,
      label(pt(marker.x, marker.y - 24), id === 'rail' ? (g.cargo ? 'Бросок' : 'Перила') : 'Лаз', c0, marker),
    );
}

const { motion, mechanisms, airAndPower, lockerPoint, latch, cartTracks, handleCase, dispatch } =
  makeWorkshop(c, camera, screen, line, dot, glow, ring, ease);
// A small off-screen layer keeps the contacts behind the same shelving
// and rails as the feet, without re-masking the entire level every frame.
const contact = document.createElement('canvas');
contact.width = 180;
contact.height = 90;
function groundContact(p: Point, guard: boolean) {
  const { u, v } = world(p),
    feet = screen(p),
    s = camera.s;
  const layer = contact.getContext('2d')!;
  layer.clearRect(0, 0, 180, 90);
  layer.save();
  layer.translate(90, 45);
  layer.scale(1, 0.5);
  glow(pt(0, 0), 87, '#030912d6', layer);
  layer.restore();
  layer.beginPath();
  layer.ellipse(90, 45, 53, 26.5, 0, 0, Math.PI * 2);
  layer.strokeStyle = guard ? '#ff846788' : mint;
  layer.lineWidth = 1.35 / s;
  layer.stroke();
  layer.globalCompositeOperation = 'destination-in';
  layer.drawImage(floorMask, (u - 90) / 2, (v - 45) / 2, 90, 45, 0, 0, 180, 90);
  layer.globalCompositeOperation = 'source-over';
  c.drawImage(contact, feet.x - 90 * s, feet.y - 45 * s, 180 * s, 90 * s);
}
// The mesh carries the badge during patrol. Only use the small flat
// counterpart for the hand-off, Ren's scan and the sprite renderer.
function pass(p: Point, tilt: number) {
  const unit = Math.max(0.3, 1.5 * camera.s);
  c.save();
  c.translate(p.x, p.y);
  c.rotate(tilt);
  c.scale(unit, unit);
  c.fillStyle = '#091524';
  c.fillRect(-8, -11, 16, 22);
  c.fillStyle = '#bcd4d7';
  c.fillRect(-3, -13, 6, 5);
  c.fillStyle = '#ffb332';
  c.fillRect(-6, -7, 12, 16);
  c.fillStyle = '#172535';
  c.fillRect(-6, -3, 12, 3);
  c.fillStyle = '#fff4bd';
  c.fillRect(-4, 5, 8, 2);
  c.restore();
}
function cardReader(g: Game) {
  const p = reader(),
    s = camera.s;
  const color = g.doorLocked || g.alarm ? red : !g.caseProtected ? mint : amber;
  const w = Math.max(9, 48 * s);
  c.save();
  c.translate(p.x, p.y);
  c.transform(1, 0.5, 0, 1, 0, 0);
  c.fillStyle = '#071521';
  c.fillRect(-w / 2, -w * 0.73, w, 1.46 * w);
  c.fillStyle = '#354454';
  c.fillRect(-w * 0.4, -w * 0.61, w * 0.8, w * 1.2);
  c.fillStyle = color;
  c.fillRect(-w * 0.32, -w * 0.5, w * 0.64, w * 0.16);
  c.fillRect(-w * 0.27, -w * 0.1, w * 0.54, w * 0.41);
  c.fillStyle = '#112237';
  c.fillRect(-w * 0.27, 0, w * 0.54, w * 0.12);
  c.restore();
  if (g.cardCheck || g.canScanCard || g.effect?.kind === 'scan') {
    glow(p, w * (1.8 + 0.4 * Math.sin(g.time * 6)), color + '88');
  }
}
function actor(g: Game, guard: boolean, clock: number, reveal = 0) {
  const { s, w, h, x, y } = camera;
  const effect = g.effect,
    age = effect ? g.time - effect.t : 10;
  const locker = !guard && effect?.item === 'locker' && age < 0.64;
  if (!guard && g.hidden && !locker) return;
  const entering = locker ? (g.hidden ? ease((age - 0.12) / 0.41) : 1 - ease(age / 0.38)) : 0;
  if (entering >= 1) return;
  const press =
    !guard && g.inRelay && !g.route.length
      ? ease((g.time - g.relayPressedAt) / 0.22) * (1 - ease((g.time - g.relayPressedAt - 0.37) / 0.28))
      : 0;
  const p = guard
    ? g.guard
    : g.changingFloor
    ? between(g.pos, relayPoint(g.pos), ease(g.descent / 0.18))
    : g.inRelay
    ? relayPoint(g.pos, press)
    : entering
    ? between(g.pos, fixed.locker, 0.7 * entering)
    : g.pos;
  const dir = guard ? g.heading : g.facing;
  const jump = !guard && g.transit?.id === 'rail' ? Math.sin(g.crossingProgress * Math.PI) : 0;
  const z = guard ? 0 : g.platformHeight + 0.94 * jump + g.ladderHeight;
  const at = screen(p, z);
  if (!guard && g.arrival < 1) glow(at, 91 * s, '#0b1329dd');
  else if (!guard && g.inRelay && !g.changingFloor) glow(at, 75 * s, '#010716c0');
  else if (!locker && (guard || !g.transit)) groundContact(p, guard);
  c.save();
  c.globalAlpha = (1 - entering) * (!guard && g.cloakLeft ? 0.46 + 0.54 * (1 - ease(g.cloakLeft / 0.13)) : 1);
  if (guard && g.warehouseControls && revealRen(g)) {
    c.globalAlpha = Math.max(0.55, propOpacity(g.pos, g.guard, 245, 50));
  }
  c.translate(w / 2 + x - centerU * s, h / 2 + y - camera.pivotV * s);
  c.scale(s, s);
  c.imageSmoothingQuality = 'high';
  actors(c, g, guard, full(p, z), dir, standby, clock / 1000, reveal);
  c.restore();
  if (g.departing || locker || (!guard && (g.transit || (!g.inRelay && z < -0.5)))) return;
  if (guard) {
    if (spriteActors && !g.hasCard && g.caseProtected && !g.doorLocked) {
      pass(badgePoint(p, dir, g.cardCheck), -0.08);
    }
    const b = pt(at.x, at.y - 292 * s);
    if (g.detected > 0 || g.mode !== 'patrol') {
      dot(b, 11, '#181826');
      c.font = 'bold 15px system-ui';
      c.fillStyle = g.mode === 'aim' || g.alarm ? red : amber;
      c.textAlign = 'center';
      if (g.onRadio) {
        dot(b, 1.8, amber);
        c.lineWidth = 1.5;
        c.strokeStyle = amber;
        for (const side of [0, Math.PI]) {
          for (const radius of [4.5, 7.5]) {
            c.beginPath();
            c.arc(b.x, b.y, radius, side - 0.8, side + 0.8);
            c.stroke();
          }
        }
      } else c.fillText(g.mode === 'aim' || g.alarm ? '!' : '?', b.x, b.y + 5);
      if (g.detected) {
        c.fillStyle = '#121521';
        c.fillRect(b.x - 22, b.y - 19, 44, 5);
        c.fillStyle = red;
        c.fillRect(b.x - 22, b.y - 19, 44 * g.detected, 5);
      }
    }
  } else {
    const a = pt(at.x, at.y - 294 * s);
    c.fillStyle = mint;
    c.beginPath();
    c.moveTo(a.x - 5, a.y - 3);
    c.lineTo(a.x + 5, a.y - 3);
    c.lineTo(a.x, a.y + 3);
    c.fill();
  }
}
let lastShot: Game['fired'];
let flashStart = 0;
function targeting(g: Game, clock: number) {
  if (g.fired !== lastShot) {
    lastShot = g.fired;
    flashStart = clock;
  }
  const flash = g.fired && clock - flashStart < 170 ? g.fired : undefined;
  if (!flash && (g.mode !== 'aim' || g.outcome)) return;
  const from = flash?.from ?? g.guard,
    to = flash?.to ?? g.pos;
  const reach = Math.min(0.95 / Math.max(0.01, dist(from, to)), 0.75);
  const muzzle = g.searchingBelow
    ? screen(fixed.service, 0.12)
    : screen(pt(from.x + (to.x - from.x) * reach, from.y + (to.y - from.y) * reach), 1.65);
  const target = screen(g.inRelay ? relayPoint(to) : to, g.ladderHeight + (g.quiet ? 1 : 1.32));
  if (flash) {
    c.save();
    c.globalAlpha = 1 - (clock - flashStart) / 170;
    line(muzzle, target, '#fff3bb', 3);
    glow(muzzle, 37, '#ffb444');
    dot(muzzle, 5, '#fff9cd');
    glow(target, 46, '#ff5037');
    dot(target, 4, '#ffffff');
    c.restore();
    return;
  }
  const r = 7 + 16 * Math.min(1, g.shot / g.aimDuration);
  line(muzzle, target, '#ff262950', 5);
  line(muzzle, target, '#ff8880', 1.25);
  glow(muzzle, 10, '#ff342a');
  dot(target, 2.5, '#ff4036');
  c.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    c.moveTo(target.x + Math.cos(a) * (r + 4), target.y + Math.sin(a) * (r + 4));
    c.lineTo(target.x + Math.cos(a) * r, target.y + Math.sin(a) * r);
    c.arc(target.x, target.y, r, a, a + Math.PI / 2);
  }
  c.strokeStyle = '#510e19';
  c.lineWidth = 3;
  c.stroke();
  c.strokeStyle = '#ff7465';
  c.lineWidth = 1.6;
  c.stroke();
}
function boltArc(g: Game, target?: Point) {
  const b = g.bolt;
  if (!b && !target) return;
  const from = b?.from ?? g.pos,
    to = b?.to ?? target!;
  const at = (t: number) => screen(between(from, to, t), (1 - t) * (1.56 + 3.9 * t) + 0.06);
  if (!b) {
    const color = g.canThrowTo(to) ? mint : red;
    for (let i = 1; i < 17; i++) dot(at(i / 17), 2.1, color);
    ring(screen(to), 62 * camera.s, color, 2.4);
    return;
  }
  if (g.time < b.launched + 0.19 || g.time > b.lands + 1.6) return;
  const t = Math.min(1, (g.time - b.launched - 0.19) / (b.lands - b.launched - 0.19));
  const q = at(t);
  if (t === 1)
    q.y -=
      Math.max(0, 1 - (g.time - b.lands) * 2) * Math.abs(Math.sin((g.time - b.lands) * 20)) * 27 * camera.s;
  else line(at(Math.max(0, t - 0.11)), q, '#ffdea4aa', 2);
  dot(q, 4.2, amber);
  dot(q, 2, '#192137');
}
function paintBackdrop(g: Game, blackOut: number) {
  const { w, h, s, x, y } = camera;
  const key = [s, x, y, g.optic, blackOut].join(',');
  if (key === backgroundKey) return;
  backgroundKey = key;
  const c = backdrop.getContext('2d')!;
  c.imageSmoothingQuality = 'high';
  c.clearRect(0, 0, w, h);
  const origin = pt(w / 2 + x - centerU * s, h / 2 + y - camera.pivotV * s);
  glow(pt(w / 2 + x, h / 2 + y + 416 * s), 835 * s, '#020a13e0', c);
  c.save();
  if (g.optic) c.filter = 'saturate(.6) hue-rotate(18deg)';
  if (blackOut < 1) c.drawImage(art.room, origin.x, origin.y, roomWidth * s, roomHeight * s);
  c.restore();
  if (blackOut) {
    c.globalAlpha = blackOut;
    c.drawImage(art.standby, origin.x, origin.y, roomWidth * s, roomHeight * s);
    for (const p of [fixed.light, fixed.door, fixed.lift]) glow(screen(p, 1), 200 * s, '#fe69452d', c);
  }
  c.globalAlpha = 1;
  c.save();
  c.globalCompositeOperation = 'screen';
  if (blackOut < 1) {
    c.globalAlpha = 1 - blackOut;
    for (const y of [2.91, 3.8, 4.67, 5.55]) glow(screen(pt(0.22, y), 3.12), 137 * s, '#ff632018', c);
    for (const x of [4, 5, 6]) glow(screen(pt(x, 0.32), 3.11), 143 * s, '#17d1ec26', c);
    glow(screen(fixed.case, 1.2), 119 * s, '#ffc15626', c);
    glow(screen(pt(fixed.tunnel.x, fixed.tunnel.y + 0.49), 0.86), 75 * s, '#58e6fc27', c);
  }
  c.restore();
  // Bare metal along the old scrape, running to the previous drum seat.
  // Keep wear on the floor after the drum moves. No outline around the lid.
  for (const side of [-1, 1]) {
    for (const [a, b, d] of [
      [1.04, 1.31, 0.32],
      [1.35, 1.77, 0.32],
      [1.17, 1.65, 0.38],
    ]) {
      const y = fixed.service.y + side * d;
      line(screen(pt(a, y), 0.02), screen(pt(b, y), 0.02), '#15202ec4', 6 * s, c);
      line(
        screen(pt(a, y), 0.038),
        screen(pt(b, y), 0.038),
        blackOut > 0.5 ? '#7a8b99a0' : '#ffe4b9cf',
        3 * s,
        c,
      );
    }
  }
}
function firstStep(clock: number) {
  const a = screen(floorExample);
  const size = Math.max(9, 43 * camera.s) * (1 + 0.24 * (1 + Math.sin(clock * 0.004)));
  ring(a, size, '#07161f', 3);
  ring(a, size, mint, 1.6);
  dot(a, 4, '#07161f');
  dot(a, 2.7, mint);
}

// Practical lights follow the meshes in scene.py. The warm lights move
// with the objective. Cool light picks out a handle or threshold in reach.
function fixture(
  g: Game,
  id: Item,
  selected: Item | undefined,
  hint: Hint | undefined,
  aim: string,
  p = g.at(id),
  lever = 0,
) {
  const objective = g.cargo ? !g.alarm && id === 'lift' : id === 'case' && g.canPickUp;
  const focus = selected === id || hint === id || (aim === 'magnet' && g.magnetic(id));
  const proximity = g.warehouseControls ? ease((2.3 - dist(g.pos, p)) / 1.2) : 0;
  const near = id !== 'lift' && g.trail.length > 1 && !g.hidden && !g.transit && !g.danger && proximity > 0;
  if (!objective && !focus && !g.optic && !near) return;
  // The travelling handle must not shine through the stack by the lift.
  if (id === 'cart' || (id === 'case' && g.parcel.kind === 'floor')) {
    const { u, v, depth } = world(p, id === 'cart' ? 1.66 : 0.2);
    if (32 + roomDepth[Math.round(v) * roomWidth + Math.round(u)] / 16 < depth - 0.65) return;
  }
  const s = camera.s,
    warm = objective || (id === 'door' && hint === 'door');
  const tint = warm ? '#ffac34' : '#27ffdc';
  const spill = (hint || selected ? 0.18 : 0.58) * proximity;
  const power = focus ? 0.86 : objective ? 0.7 : g.optic ? 0.65 : spill;
  const pulse = Math.min(1, 0.66 + 0.31 * motion.cue(id) + 0.12 * Math.sin(g.time * 3 + p.x + p.y));
  c.save();
  c.lineCap = 'round';
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = power * pulse;
  function lamp(a: Point, b: Point, width = 5, spread = 58) {
    strips.push({ id, a, b });
    const center = between(a, b, 0.5);
    glow(center, spread * s, tint + 'ae');
    line(a, b, tint + '55', Math.max(3, 2.7 * width * s));
    line(a, b, tint, Math.max(1.6, width * s));
    line(a, b, warm ? '#ffdea2' : '#cdfffa', Math.max(0.7, width * s * 0.4));
  }
  const at = (x: number, y: number, z: number) => screen(pt(x, y), z);
  switch (id) {
    case 'case': {
      const home = g.parcel.kind === 'home';
      const size = home ? 1 : 0.69,
        base = home ? 0.99 : 0;
      const front = (x: number, z: number) => at(p.x + x * size, p.y + 0.335 * size, base + z * size);
      lamp(front(-0.22, 0.27), front(0.22, 0.27), 6, 88);
      lamp(front(0.41, 0.27), at(p.x + 0.44 * size, p.y - 0.26 * size, base + 0.27 * size), 2, 42);
      break;
    }
    case 'lift':
      for (const [x, y] of [
        [5.61, 8.44],
        [8.44, 5.61],
      ])
        lamp(at(x - 0.06, y, 1.6 + g.platformHeight), at(x + 0.06, y, 1.6 + g.platformHeight), 10, 85);
      break;
    case 'door':
      if (!g.open) lamp(at(1.74, 2.665, 2.208), at(2.26, 2.665, 2.208), 7, 78);
      for (const x of [1.45, 2.55]) lamp(at(x, 2.69, 0.2), at(x, 2.69, 2.52), 3.7, 53);
      break;
    case 'cart':
      lamp(at(p.x + 0.57, p.y - 0.37, 1.66), at(p.x + 0.57, p.y + 0.37, 1.66));
      lamp(at(p.x - 0.55, p.y - 0.37, 1.66), at(p.x - 0.55, p.y + 0.37, 1.66));
      break;
    case 'locker':
      if (!g.hidden && motion.angle < 0.7) {
        lamp(lockerPoint(0.23, 0.98, motion.angle, 0.06), lockerPoint(0.23, 1.33, motion.angle, 0.06), 7, 85);
        // Ren can stand directly in front of the latch. Spill light through
        // the top louvre so the locker still reads at arm's length.
        lamp(lockerPoint(0.21, 2.1), lockerPoint(0.67, 2.1), 3, 54);
      }
      break;
    case 'radio':
      c.globalAlpha *= 0.55;
      lamp(at(0.4, 5.68, 1.39), at(0.4, 6.32, 1.39), 5, 65);
      break;
    case 'light': {
      c.globalAlpha *= 0.78;
      const tip = at(7, 0.65 + 0.12 * Math.sin(Math.PI * lever), 1.42 - 0.54 * lever);
      lamp(pt(tip.x - 20 * s, tip.y - 10 * s), pt(tip.x + 20 * s, tip.y + 10 * s), 9, 81);
      break;
    }
    case 'rail':
      lamp(at(3.5, 0.76, 1.05), at(3.5, 1.24, 1.05), 7, 74);
      break;
    case 'tunnel':
      lamp(at(p.x - 0.28, p.y + 0.56, 1.04), at(p.x + 0.28, p.y + 0.56, 1.04), 6, 86);
      glow(at(p.x, p.y + 0.55, 0.25), 76 * s, tint + '84');
      break;
  }
  c.restore();
}
// Clip the beams once against the depth pass. The tall bulkhead, fan
// and duct can each hide part of a line, even at the overview scale.
const sensorHeight = 1.27;
const emitters = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
].map(([x, y]) => pt(fixed.case.x + x * sensorRadius, fixed.case.y + y * sensorRadius));
const beams: { start: Point; end: Point; side: number }[] = [];
function exposed(p: Point, z: number) {
  const { u, v, depth } = world(p, z);
  return 32 + roomDepth[Math.round(v) * roomWidth + Math.round(u)] / 16 >= depth - 0.15;
}
function prepareSensors() {
  beams.length = 0;
  emitters.forEach((start, i) => {
    const end = emitters[(i + 1) % emitters.length];
    let begin: Point | undefined;
    for (let n = 0; n <= 128; n++) {
      const p = between(start, end, n / 128);
      const visible = exposed(p, sensorHeight);
      if (visible) begin ??= p;
      if (begin && (!visible || n === 128)) {
        beams.push({ start: begin, end: p, side: i });
        begin = undefined;
      }
    }
  });
}
// The same red pulse appears on the remote cut-off.
function sensorLoop(g: Game, clock: number) {
  const s = camera.s;
  const time = g.started ? g.animationTime : clock / 1000;
  const power = g.alarm || g.sensorsArmed;
  const remaining = g.diagnosticSeconds;
  const ending = remaining > 0 && remaining <= 3;
  const pulse = 0.5 + 0.5 * Math.sin(time * (g.alarm || ending ? 9 : 3.3));
  // The patrol tests the circuit. Keep the red beams live until Ren authorizes entry.
  const testing = power && g.cardCheck === 1;
  const switched = !g.power && g.effect?.item === 'light' ? g.time - g.effect.t : Infinity;
  const backup = g.sensorsArmed ? ease((switched - 0.25) / 0.2) * (1 - ease((switched - 0.55) / 0.7)) : 0;
  const color = testing || ending ? amber : power ? '#ff433a' : '#76ffe1';
  c.save();
  c.lineCap = 'round';
  if (power)
    for (const { start, end } of beams) {
      const a = screen(start, sensorHeight),
        b = screen(end, sensorHeight);
      line(a, b, '#ff231a42', Math.max(2, (12 + 15 * backup) * s));
      line(a, b, '#ff574ed9', Math.max(0.93, 4.4 * s));
      const spot = between(a, b, (((time * 0.55) % 1) + 1) % 1);
      glow(spot, 30 * s, '#ff412084');
    }
  // The cut-off is immediate. A short afterglow retracts in sequence.
  const elapsed = seconds(diagnosticDuration - g.diagnosticLeft);
  if (remaining && elapsed < 0.52) {
    for (const { start, end, side } of beams) {
      const t = ease((elapsed - side * 0.09) / 0.25);
      if (t >= 1) continue;
      const a = screen(start, sensorHeight);
      const b = between(screen(end, sensorHeight), a, t);
      line(a, b, '#76ffe1aa', Math.max(1, 4 * s));
      glow(b, 56 * s, '#76ffe1ba');
    }
  }
  for (const p of emitters) {
    if (!exposed(p, sensorHeight)) continue;
    const a = screen(p, sensorHeight);
    glow(a, (testing ? 84 : 34 + (remaining ? 54 : 20) * pulse + 50 * backup) * s, color + 'ad');
    dot(a, Math.max(1.45, (testing ? 13 : remaining ? 10 : 7) * s), color);
    dot(a, Math.max(0.67, 3 * s), '#fff3c8');
  }
  if (g.alarm) {
    c.globalAlpha = 0.35 + 0.55 * pulse;
    for (const p of [screen(fixed.door, 2.69), screen(fixed.case, 1.34), screen(fixed.lift, 0.1)])
      glow(p, 340 * s, '#ff230096');
  }
  c.restore();
}
function hydraulics(g: Game) {
  const z = g.platformHeight,
    s = camera.s;
  for (const p of [pt(6.33, 7.36), pt(7.36, 6.33)]) {
    // The two fixed cylinders in the shaft terminate at -2.09.
    const base = screen(p, -2.09),
      rod = screen(p, z - 0.39);
    if (rod.y >= base.y) continue;
    const steel = c.createLinearGradient(base.x - 25 * s, 0, base.x + 25 * s, 0);
    steel.addColorStop(0, '#081524');
    steel.addColorStop(0.24, '#1c4960');
    steel.addColorStop(0.38, standby ? '#235166' : '#6899ab');
    steel.addColorStop(0.57, '#1e3e53');
    steel.addColorStop(1, '#0b1725');
    c.fillStyle = steel;
    c.fillRect(base.x - 25 * s, rod.y, 50 * s, base.y - rod.y);
    line(pt(base.x - 25 * s, base.y), pt(base.x + 25 * s, base.y), '#0c1820', 6 * s);
  }
  for (const p of [pt(5.43, 8.29), pt(8.29, 5.43)]) {
    const lamp = screen(p, 0.5);
    const moving = g.movingLift && Math.sin(g.arrival * 19) > 0;
    glow(lamp, 83 * s, moving ? '#ff6027de' : '#ffc17b52');
    if (moving) dot(lamp, 10 * s, '#ffeabd');
    const shoe = screen(p, z - 0.08);
    glow(shoe, 92 * s, g.movingLift ? '#7ceaffac' : '#79e5ff45');
  }
}
// Both passes share the same camera and pivot. The handrail always
// passes in front of Ren, including when the lift is below the floor.
function liftLayer(g: Game, layer: 'platform' | 'railing') {
  const pos = screen(fixed.lift, g.platformHeight);
  const image = (standby ? dimmed : art)[layer];
  const w = image.width * camera.s,
    h = image.height * camera.s;
  c.save();
  if (layer === 'railing' && revealRen(g) && g.warehouseControls && g.near('lift'))
    c.globalAlpha = Math.min(1, 0.36 + (8 - Math.max(g.pos.x, g.pos.y)) * 0.56);
  c.drawImage(image, pos.x - w / 2, pos.y - h / 2, w, h);
  c.restore();
}
// The right hinge swings away from the barrel. The guard stands behind the lid.
function hatch(g: Game) {
  const s = camera.s;
  const edge = (x: number, y: number, angle = 0) =>
    screen(pt(2.46 - x * Math.cos(angle), 7 + y), 0.047 + x * Math.sin(angle));
  const angle = ease(g.relayReveal) * 1.51;
  c.beginPath();
  for (const a of [edge(0, -0.46), edge(0.92, -0.46), edge(0.92, 0.46), edge(0, 0.46)]) c.lineTo(a.x, a.y);
  c.fillStyle = '#06101b';
  c.fill();
  for (const y of [-0.46, 0.46]) line(edge(0, y), edge(0.92, y), '#7496a3', 6 * s);
  for (const x of [0, 0.92]) line(edge(x, -0.46), edge(x, 0.46), '#3a5261', 7 * s);
  for (let i = 0; i < 8; i++) {
    const y = i * 0.116 - 0.406;
    line(edge(0, y, angle), edge(0.91, y, angle), '#111b29', 9 * s);
    line(edge(0, y, angle), edge(0.91, y, angle), '#78919c', 4 * s);
  }
  for (const y of [-0.46, 0.46]) line(edge(0, y, angle), edge(0.92, y, angle), '#577989', 11 * s);
  for (const x of [0, 0.46, 0.92]) {
    line(edge(x, -0.46, angle), edge(x, 0.46, angle), '#192637', 13 * s);
    line(edge(x, -0.46, angle), edge(x, 0.46, angle), '#a2baca', 5 * s);
  }
  line(edge(0.935, -0.2, angle), edge(0.935, 0.2, angle), '#ed9f44', 10 * s);
}
export function relayHit(p: Point) {
  const s = camera.s;
  const panel = dist(p, screen(relaySwitch, relaySwitch.z));
  const ladder = stripDistance(p, screen(relay.exit, 0.12 - relayDepth), screen(relay.exit));
  if (panel < Math.max(23, 87 * s) && panel < ladder) return 'button';
  if (ladder < Math.max(19, 72 * s)) return 'exit';
}
// The slab and lift well occlude the bay. Until the hatch opens, leave the skyline visible.
function bayLayer(img: HTMLImageElement, alpha: number) {
  const center = screen(bayCenter, bayCenter.z);
  const w = img.width * camera.s,
    h = img.height * camera.s;
  c.globalAlpha = alpha;
  c.drawImage(img, center.x - w / 2, center.y - h / 2, w, h);
  c.globalAlpha = 1;
}
function drawRelay(g: Game, clock: number) {
  const { s } = camera;
  c.save();
  c.globalAlpha = ease(g.relayReveal);
  const pushed = ease((g.time - g.relayPressedAt - 0.1) / 0.18);
  const color = pushed > 0.5 ? mint : '#ff4535';
  const face = screen(pt(relaySwitch.x + 0.057 * (1 - pushed), relaySwitch.y), relaySwitch.z);
  glow(face, (96 + 21 * Math.sin(g.time * 3.3)) * s, color + 'ad');
  c.save();
  c.translate(face.x, face.y);
  c.transform(1, -0.5, 0, 1.225, 0, 0);
  dot(pt(0, 0), 31 * s, color);
  dot(pt(-4 * s, -5 * s), 14 * s, '#fffae780');
  c.restore();
  const spot = g.flashlight;
  if (spot) {
    const from = screen(fixed.service, -0.14),
      to = screen(relayPoint(spot), -relayDepth);
    const r = beamRadius * 0.8 * 96 * Math.SQRT2 * s;
    const beam = c.createLinearGradient(from.x, from.y, to.x, to.y);
    beam.addColorStop(0, '#fffadaaf');
    beam.addColorStop(0.45, '#ffec9f4d');
    beam.addColorStop(1, '#ffdc801f');
    c.beginPath();
    c.moveTo(from.x - 5 * s, from.y);
    c.lineTo(to.x - r, to.y);
    c.ellipse(to.x, to.y, r, r * 0.5, 0, Math.PI, 0, true);
    c.lineTo(from.x + 5 * s, from.y);
    c.fillStyle = beam;
    c.fill();
    glow(from, 59 * s, '#fffadbcc');
    glow(to, 1.44 * r, '#ffd56ba0');
    c.beginPath();
    c.ellipse(to.x, to.y, r, r * 0.5, 0, 0, Math.PI * 2);
    c.fillStyle = '#ffedab66';
    c.fill();
    c.lineWidth = Math.max(1, s * 5);
    c.strokeStyle = g.inBeam ? red : '#fff8cae0';
    c.stroke();
  } else if (g.sees(fixed.service)) {
    const lamp = screen(relay.exit, 3.66 - relayDepth);
    glow(lamp, 91 * s, '#fe3625bb');
    dot(lamp, 8 * s, red);
  }
  c.restore();
  drawRoute(g);
  actor(g, false, clock);
  if (g.inRelay) bayLayer(art.bank, revealRen(g) ? propOpacity(g.pos, pt(1, 7), 170, 112) : 1);
  targeting(g, clock);
}
export function draw(
  g: Game,
  clock: number,
  selected?: Item,
  aim = '',
  trail?: Point[],
  throwAt?: Point,
  hint?: Hint,
) {
  camera.followLift(g.platformHeight, ease(g.relayReveal));
  const { w, h, s, x, y } = camera;
  const effect = g.effect,
    age = effect ? g.time - effect.t : 10;
  const lever = effect?.item === 'light' ? ease((age - 0.1) / 0.32) : 1;
  const blackOut = g.power ? 1 - lever : lever;
  const emergencyLight = blackOut > 0.5;
  if (standby !== emergencyLight) {
    standby = emergencyLight;
  }
  paintBackdrop(g, blackOut);
  c.save();
  c.clearRect(0, 0, w, h);
  c.globalAlpha = 0.8;
  // Distant towers move more slowly than the warehouse.
  const bleed = (camera.zoom - 1) * 0.045;
  const dx = x - (camera.frame.x + camera.frame.width / 2 - w / 2);
  const dy = y - (camera.frame.y + camera.frame.height / 2 - h / 2);
  c.translate(-w * bleed + dx * 0.06, -h * bleed + dy * 0.06);
  c.scale(1 + 2 * bleed, 1 + 2 * bleed);
  c.drawImage(city, 0, 0, w, h);
  passingTrain(c, w, h, clock);
  c.globalAlpha = 1;
  c.restore();
  c.beginPath();
  c.strokeStyle = '#8ccbf329';
  c.lineWidth = 0.85;
  for (let i = 0; i < 110; i++) {
    const a = ((i * 0.61803398875) % 1) * w,
      b = (clock * (0.15 + (i % 3) * 0.033) + i * 431.37 + i * i * 19.7) % h;
    c.moveTo(a, b);
    c.lineTo(a - 1.7, b + 9);
  }
  c.stroke();
  if (g.relayReveal > 0) bayLayer(art.relay, ease(g.relayReveal));
  c.save();
  c.resetTransform();
  c.drawImage(backdrop, 0, 0);
  c.restore();
  dispatch(g, emergencyLight);
  const reveal = cutaway(c, g, screen(g.pos), s, standby ? art.behindDark : art.behind);
  c.save();
  motion.update(g, selected, hint);
  airAndPower(g);
  c.globalAlpha = g.power ? Math.min(1, 0.67 + 0.3 * Math.sin(g.time * 3.5) + motion.rattle) : 0.16;
  glow(screen(pt(7, 0.11), 2.13), 64 * s, blackOut ? '#ff2215c0' : '#ff421c65');
  c.restore();
  hydraulics(g);
  liftLayer(g, 'platform');
  strips.length = 0;
  const handlePosition = blackOut + motion.rattle * (1 - 2 * blackOut);
  mechanisms(g, handlePosition);
  cartTracks(g);
  overlay(g, aim, trail);
  sensorLoop(g, clock);
  for (const id of ['locker', 'radio', 'light', 'rail', 'tunnel', 'lift'] as const) {
    fixture(g, id, selected, hint, aim, g.at(id), handlePosition);
  }
  if (
    !g.transit &&
    !aim &&
    (selected === 'rail' || selected === 'tunnel' || (g.cargo && (g.near('rail') || g.near('tunnel'))))
  ) {
    const id = selected === 'rail' || selected === 'tunnel' ? selected : g.near('rail') ? 'rail' : 'tunnel';
    const p = g.route.at(-1) ?? g.pos;
    const landing = id === 'rail' ? otherSide(id, p) ?? pt(p.x <= 3 && p.y <= 2 ? 4 : 3, 1) : fixed.tunnel;
    const radius = g.passageNoise(id);
    if (radius) {
      c.save();
      c.setLineDash([6, 5]);
      ring(screen(landing), 135 * s * radius, amber + 'c9', 1.6);
      c.restore();
    }
  }
  const objs: { depth: number; render: () => void }[] = [];
  const add = (p: Point, render: () => void) => objs.push({ depth: p.x + p.y, render });
  const opacity = (p: Point, height: number, width: number) =>
    g.warehouseControls && revealRen(g) ? propOpacity(g.pos, p, height, width, g.quiet) : 1;
  const box = g.parcel;
  if (box.kind === 'home')
    add(fixed.case, () => {
      c.save();
      c.globalAlpha = opacity(fixed.case, 185, 80);
      sprite('case', fixed.case, 0.99);
      c.restore();
      fixture(g, 'case', selected, hint, aim);
    });
  const t = ease(age / 0.46);
  const { pos: door, settled } = gatePose(g);
  add(door, () => {
    c.save();
    c.globalAlpha = opacity(door, 300, 65);
    sprite('gate', door);
    if (settled) {
      latch(g);
      if (g.doorLocked && !g.open) {
        glow(screen(door, 1.42), 114 * s, '#fe3625a0');
        for (const z of [1.32, 1.52]) {
          line(screen(pt(1.57, 2.65), z), screen(pt(2.43, 2.65), z), red, 11 * s);
        }
      } else fixture(g, 'door', selected, hint, aim);
    }
    c.globalAlpha = opacity(readerPost, 200, 26);
    cardReader(g);
    c.restore();
  });
  const sliding = effect?.kind === 'cart' && age < 0.52;
  const nudge = motion.cue('cart') * 0.121 * (g.canRoll(1) ? 1 : g.canRoll(-1) ? -1 : 0);
  const cart = sliding
    ? between(effect.p, effect.q, ease((age - 0.09) / 0.34))
    : pt(g.cart.x + nudge, g.cart.y);
  add(cart, () => {
    // Let the destination and Ren show through when using the floor behind the load.
    const behind = (q: Point) => {
      const dx = g.cart.x - q.x,
        dy = g.cart.y - q.y;
      return dx > 0 && dy > 0 && dx + dy <= 4 && Math.abs(dx - dy) < 1;
    };
    const goal = g.route.at(-1);
    c.save();
    c.globalAlpha = goal && g.warehouseControls && behind(goal) ? 0.35 : opacity(cart, 200, 94);
    sprite('cart', cart);
    c.restore();
    fixture(g, 'cart', selected, hint, aim, cart);
  });
  const moved = ease((g.time - g.barrelMovedAt - 0.075) / 0.52);
  const drum = between(fixed.service, g.barrel, moved);
  add(drum, () => {
    const image = (standby ? dimmed : art).barrel;
    const a = screen(drum, 0.5 + 0.033 * Math.sin(moved * Math.PI));
    c.save();
    const foot = screen(drum);
    c.translate(foot.x, foot.y);
    c.scale(1, 0.5);
    glow(pt(0, 0), 94 * s, '#040c18ea');
    c.restore();
    c.save();
    c.globalAlpha = opacity(drum, 140, 72);
    c.translate(a.x, a.y);
    c.rotate(0.095 * Math.sin(moved * Math.PI * 2));
    c.drawImage(image, -144 * s, -144 * s, 288 * s, 288 * s);
    c.restore();
  });
  add(g.guard, () => actor(g, true, clock));
  if (!g.warehouseControls) add(fixed.service, () => hatch(g));
  if (g.warehouseControls) add(g.pos, () => actor(g, false, clock, reveal));
  if (box.kind === 'floor') {
    const drop = effect?.kind === 'drop' ? 1 - ease(age / 0.4) : 0;
    add(box.p, () => {
      c.save();
      c.globalAlpha = opacity(box.p, 62, 55);
      sprite('case', box.p, drop * 0.49, 0.69);
      c.restore();
      if (!drop) fixture(g, 'case', selected, hint, aim);
    });
  } else if (box.kind === 'flight') {
    const f = ease((g.time - box.start - 0.18) / (box.lands - box.start - 0.18));
    const p = between(box.from, box.to, f);
    add(p, () => ring(screen(p), 38 * s, '#0007', 3));
    add(box.to, () => sprite('case', p, 0.82 * (1 - f) + 1.55 * Math.sin(f * Math.PI), 0.69));
  }
  if (g.cargo && effect?.item === 'case' && effect.kind === 'use' && age < 0.49) {
    const f = ease((age - 0.08) / 0.41);
    const carried = between(effect.q, g.pos, 0.82 * f);
    add(carried, () =>
      effect.q === fixed.case
        ? sprite('case', carried, 0.99 + 0.25 * f + 0.11 * Math.sin(f * Math.PI), 1 - 0.4 * f)
        : sprite('case', carried, 0.52 * f, 0.69),
    );
  }
  if (g.cargo && effect?.kind === 'magnet' && effect.item === 'case' && t < 1) {
    const carried = between(effect.q, effect.p, t);
    add(carried, () =>
      sprite(
        'case',
        carried,
        effect.q === fixed.case ? 1 : t,
        (effect.q === fixed.case ? 1 : 0.7) * (1 - 0.4 * t),
      ),
    );
  }
  objs.sort((a, b) => a.depth - b.depth).forEach((o) => o.render());
  if (effect && age < 0.6 && (effect.kind === 'steal' || effect.kind === 'scan')) {
    const steal = effect.kind === 'steal';
    const hand = screen(g.pos, g.quiet ? 0.92 : 1.32);
    const a = steal ? badgePoint(effect.q, g.heading) : hand;
    const b = steal ? hand : reader();
    const f = ease((age - 0.06) / 0.39);
    const p = between(a, b, f);
    p.y -= 56 * s * Math.sin(Math.PI * f);
    pass(p, -0.08 - 0.5 * Math.sin(Math.PI * f));
  }
  liftLayer(g, 'railing');
  if (!g.warehouseControls) {
    tags.clear();
    strips.length = 0;
    drawRelay(g, clock);
    return;
  }
  if (g.departing) return;
  if (effect && t < 1 && ['magnet', 'blink'].includes(effect.kind)) {
    const a = screen(effect.p, 1),
      b = screen(effect.q, 1);
    c.globalAlpha = 1 - t;
    line(a, b, mint, 4);
    glow(a, 66, mint + 'aa');
    glow(b, 52, mint + 'ab');
    c.globalAlpha = 1;
  }
  if (g.movingLift) glow(screen(fixed.lift, g.platformHeight), 270 * s, '#55e4f43c');
  if (!aim) cartHints(g, cart);
  tags.clear();
  if (g.waitingInside) {
    const tr = g.transit!;
    for (const exit of [tr.from, tr.to]) ring(screen(exit), 57 * s, g.sees(exit) ? red : mint, 2);
    label(screen(fixed.tunnel, 1.7), 'В укрытии', mint);
  }
  if (box.kind === 'guard') label(screen(g.guard, 2.77), 'К-17', amber);
  for (const id of items) {
    if (id === 'service' || id === 'barrel') continue;
    if (id === 'case' && (!g.canPickUp || g.beforeVault)) continue;
    if ((id === 'rail' || id === 'tunnel') && !aim) {
      if (!g.transit && (g.optic || selected === id)) passageHint(g, id, selected === id);
      continue;
    }
    const a = screen(id === 'cart' ? cart : id === 'door' ? door : g.at(id), markerHeight(g, id)),
      target = g.cargo ? id === 'lift' : id === 'case';
    const active = aim === 'magnet' && g.magnetic(id);
    if (aim === 'blink' || !camera.contains(a)) continue;
    const color = active || selected === id ? mint : target ? amber : g.near(id) ? mint : '#baf3ff';
    if (
      active ||
      (id === 'case' && box.kind === 'floor') ||
      (g.optic && aim !== 'magnet') ||
      (id === 'radio' && g.radioAt) ||
      (g.hidden && id === 'locker')
    ) {
      const b = pt(
        a.x + (id === 'door' ? -29 : id === 'case' && box.kind === 'floor' ? 38 : 0),
        a.y - (id === 'lift' ? -26 : id === 'door' ? 16 : id === 'cart' ? 38 : 24),
      );
      tags.set(
        id,
        label(
          b,
          id === 'radio' && g.radioAt
            ? '♫ ' + Math.ceil(seconds(g.radioAt - g.time))
            : id === 'case'
            ? 'К-17'
            : names[id],
          color,
          a,
        ),
      );
    }
  }
  if (hint === 'step') firstStep(clock);
  boltArc(g, throwAt);
  targeting(g, clock);
}
