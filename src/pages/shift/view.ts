import { diagnosticLabel, guardSignal, readerState, type ResponseTarget } from './signals';
import { drawVentilation, ventBounds } from './ventilation';
import { bay as receivingLayout } from './rooms';
import { roomFrames, shaftFrame } from './framing';
import { fixtures, type Interactive } from './interactions';
import type { Guard } from './guard';
import { extractor as fanAsset } from './warehouseKit.json';
import { bridge, passingTrain } from './transit';
import { paintSkyline } from '../../shared/lib/skyline';
import { RoomCamera } from './camera';
import { bayReader, hitsCase, hitsReader, readerPost, readerRadius, readerSlope, vaultFloor, vaultProp, vaultReader } from './vaultTap';
import { edgePhase, edgePulse, makeWorkshop } from './workshop';
import { floorExample, type Hint } from './guide';
import { visibilityDistance } from './cone';
import { PatrolPreview } from './preview';
import { makeFigures } from './figures';
import { badgeOffset } from './motion';
import { depthQueue, doorOpacity, makeCutaway, opening, openPassage, propOpacity, revealRen, riderOnLift, roomReveal } from './occlusion';
import {
  project,
  roomWidth,
  roomHeight,
  centerU,
  hitsRack, hitsGrille,
  hitsCart, cartGrip, hitsCartGrip,
  hitsComputer,
} from './projection';
import {
  clear,
  diagnosticDuration, gripTime, receivingDoor,
  firstCell,
  sensorRadius,
  lastCell,
  fixed,
  liftDrop,
  duct, relayDepth, relay, ductPosition,
  receivingLandings,
  machines, machineIds, cardMount, steam, portal,
  receivingOrigin,
  receivingRail,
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
const roomArt: Record<string, ImageBitmap | HTMLImageElement> = {};
const dimmed: Record<string, HTMLCanvasElement> = {};
let standby = false,
  spriteActors = false;
const canvas = document.querySelector('canvas')!;
let c = canvas.getContext('2d')!;
const mint = '#7ff5dc',
  amber = '#ffca76',
  red = '#ff765d';
const full = (p: Point, z = 0) => ({ ...p, z });
const world = (p: Point, z = 0) => project(full(p, z));
const receivingOffset = {
  x: world(receivingOrigin).u - world(pt(0, 0)).u,
  y: world(receivingOrigin).v - world(pt(0, 0)).v,
};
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
export const camera = new RoomCamera(shaftFrame);

const stage = document.getElementById('stage')!;
let actors: NonNullable<Awaited<ReturnType<typeof makeFigures>>>;
const city = document.createElement('canvas');
const backdrop = document.createElement('canvas');
let displaySize = '',
  backgroundKey = '';

// Depth is measured along the camera axis. The room stores 16 steps per
// unit from 32, each prop stores 64 steps per unit relative to its foot.
let roomDepth: Uint8ClampedArray, bayDepth: Uint8ClampedArray;
let fanMask: Path2D, cabinetMask: Path2D, steamMask: Path2D;
const steamMount = { p: pt(steam.x, (steam.from+steam.to)/2), height: 1.125 };
const bayFan = fanAsset.mounts.bay;
const fanMount = { p: pt(bayFan.x + fanAsset.faceOffset, bayFan.y), height: bayFan.height };
// Sample the static depth pass once. Keep moving parts behind the return
// wall and cargo, even while the camera pans through the doorway.
function equipmentMask(depth: Uint8ClampedArray, mount: typeof cardMount, radius: number) {
  const mask = new Path2D();
  const step = 1 / 64;
  // Merge uninterrupted rows so antialiasing cannot stripe a glass pane.
  let fullRow: number | undefined;
  for (let y = -radius; y < radius; y += step) {
    let full = false;
    let start: number | undefined;
    for (let x = -radius; x <= radius; x += step) {
      const p = world(pt(mount.p.x, mount.p.y + x), mount.height + y);
      const z = 32 + depth[Math.round(p.v) * roomWidth + Math.round(p.u)] / 16;
      if (x < radius && z >= p.depth - .1) start ??= x;
      else if (start !== undefined) {
        full = start === -radius && x === radius;
        if (full) fullRow ??= y;
        else mask.rect(start, y, x - start, step);
        start = undefined;
      }
    }
    if (!full && fullRow !== undefined) {
      mask.rect(-radius, fullRow, 2*radius, y-fullRow);
      fullRow = undefined;
    }
  }
  if (fullRow !== undefined) mask.rect(-radius, fullRow, 2*radius, radius-fullRow);
  return mask;
}
let cutaway: ReturnType<typeof makeCutaway>;
type Prop = 'gate' | 'case' | 'cart';
const props = new Map<Prop, ReturnType<typeof prepareProp>>();
// A low travelling backstop on the rails. Remove this attachment when
// reverse travel returns. It has no collision or interaction of its own.
function cartBackstop(c: CanvasRenderingContext2D) {
  const steel = standby ? '#26354b' : '#435060';
  const yellow = standby ? '#956135' : '#ffb338';
  const edge = standby ? '#b88450' : '#ffe09c';
  const black = '#101b29';
  const origin = world(pt(0, 0));
  const p = (x: number, y: number, z: number) => {
    const { u, v } = world(pt(x - .98, y), z);
    return pt(u - origin.u, v - origin.v);
  };
  const face = (color: string, ...points: Point[]) => {
    c.beginPath();
    for (const q of points) c.lineTo(q.x, q.y);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  };
  c.save();
  face('#07101f77', p(-.2,-.55,0), p(.42,-.55,0), p(.42,.57,0), p(-.2,.57,0));
  // Two shoes grip the steel rails, with a bumper against each wheel.
  for (const y of [-.32, .32]) {
    const a = y - .1, b = y + .1;
    face(black, p(-.18,a,.04), p(.42,a,.04), p(.42,b,.04), p(-.18,b,.04));
    face(steel, p(-.18,a,.05), p(.39,a,.05), p(.39,b,.05), p(-.18,b,.05));
    face(black, p(.08,a,.2), p(.4,a,.12), p(.4,b,.12), p(.08,b,.2));
    line(p(-.16,y,.06), p(-.12,y,.06), '#a3aeb4', 4, c);
  }
  const l = -.52, r = .52;
  face(steel, p(.1,l,.24), p(.1,r,.24), p(.1,r,.045), p(.1,l,.045));
  face('#965023', p(-.1,r,.24), p(.1,r,.24), p(.1,r,.045), p(-.1,r,.045));
  face(yellow, p(-.1,l,.24), p(.1,l,.24), p(.1,r,.24), p(-.1,r,.24));
  for (let i = 0; i < 4; i++) {
    const y = -.49 + .24 * i;
    face(black, p(-.1,y,.24), p(.1,y+.1,.24), p(.1,y+.21,.24), p(-.1,y+.11,.24));
  }
  line(p(-.1,l,.24), p(-.1,r,.24), edge, 2, c);
  line(p(.1,l,.18), p(.1,r,.18), black, 6, c);
  line(p(-.065,r,.15), p(.065,r,.15), black, 10, c);
  line(p(-.045,r,.15), p(.045,r,.15), standby ? '#cc5032' : '#ff6242', 5, c);
  c.restore();
}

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
  function draw(p: Point, z: number, size: number, receiving = false) {
    if (receiving) {
      const a = screen(p, z), s = camera.s * scale * size;
      c.drawImage(art[id], a.x - w * 0.5 * s, a.y - pivot * s, w * s, h * s);
      return;
    }
    const origin = world(p, z),
      ratio = size * scale;
    const frame = [origin.u, origin.v, z, size, standby].join('/');
    if (frame !== key) {
      key = frame;
      ctx.clearRect(0, 0, w, h);
      if (id === 'cart') {
        ctx.save();
        ctx.translate(w / 2, pivot);
        cartBackstop(ctx);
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
      const name = file.split('/').pop()!.split('.')[0];
      // Keep both sides decoded. Browsers can evict an unused WebP between
      // the initial decode and the first frame that reveals the next room.
      if (name === 'room' || name === 'standby' || name === 'receivingWatch' || name === 'ventilation') {
        roomArt[name] = typeof createImageBitmap === 'function' ? await createImageBitmap(img).catch(() => img) : img;
      } else art[name] = img;
    }),
  );
}
export async function preload() {
  await loadArt(false);
  // Bake the blue emergency fill and warm spill from the receiving sign
  // once, so crossing in the dark costs the same single background draw.
  const bay = roomArt.receivingWatch;
  const dark = dimmed.receivingWatch = document.createElement('canvas');
  dark.width = bay.width;
  dark.height = bay.height;
  const ctx = dark.getContext('2d')!;
  ctx.drawImage(bay, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = '#04143599';
  ctx.fillRect(0, 0, dark.width, dark.height);
  const sign = project({ x: .3, y: -2.3, z: 2.45 });
  const spill = ctx.createRadialGradient(sign.u, sign.v, 0, sign.u, sign.v, 370);
  spill.addColorStop(0, '#ff50204d');
  spill.addColorStop(1, '#ff502000');
  ctx.fillStyle = spill;
  ctx.fillRect(0, 0, dark.width, dark.height);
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
  const room = readDepth('depth');
  const pivot = project(duct.pivot);
  const vent = readDepth('ventilationDepth',
    pivot.u - roomArt.ventilation.width/2, pivot.v - roomArt.ventilation.height/2);
  const mask = room.pixels;
  roomDepth = mask;
  cutaway = makeCutaway(mask);
  for (const id of ['cart', 'case', 'gate'] as const) props.set(id, prepareProp(id));
  prepareFloor(floorMask, mask, true);
  prepareSensors();
  const receiving = readDepth('receivingWatchDepth');
  bayDepth = receiving.pixels;
  prepareFloor(bayFloorMask, bayDepth, false);
  fanMask = equipmentMask(receiving.pixels, fanMount, 1);
  cabinetMask = equipmentMask(receiving.pixels, cardMount, .5);
  steamMask = equipmentMask(receiving.pixels, steamMount, 1.75);
  const actorDepth = openPassage(room, portal);
  const live = await makeFigures(actorDepth, vent, receiving).catch((e) => {
    console.warn(e);
    return undefined;
  });
  if (live) actors = live;
  else {
    const [{ makeCast }] = await Promise.all([import('./cast'), loadArt(true)]);
    actors = makeCast(art, actorDepth, vent, receiving);
    spriteActors = true;
  }
  resize();
}
export function resize() {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  const frame = stage.getBoundingClientRect();
  if (!w || !h || !frame.width || !frame.height) return;
  // Labels and buttons stay inside the stage. Scenery can extend into the
  // transient feedback row on phones and between desktop toolbar controls.
  const header = document.querySelector('header')!.getBoundingClientRect();
  const feedback = document.querySelector('footer .feedback')!.getBoundingClientRect();
  const stacked = feedback.top >= frame.bottom - 1;
  const toolbarAbove = header.bottom <= frame.y && !stacked;
  const space = { top: frame.y, bottom: frame.bottom };
  if (stacked) {
    space.top = Math.max(header.bottom, frame.y - 24);
    space.bottom = feedback.bottom;
  } else if (toolbarAbove) {
    // Only borrow the top strip if the middle half of the stage is free.
    const brand = document.querySelector('.brand')!.getBoundingClientRect();
    const tools = document.querySelector('.tools')!.getBoundingClientRect();
    if (brand.right <= frame.left + frame.width / 4 && tools.left >= frame.right - frame.width / 4)
      space.top = 0;
    space.bottom = h;
  }
  camera.fit(w, h, frame, space);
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
let visibleGrip: ReturnType<typeof cartGrip>;
const tags = new Map<Item, { x: number; y: number; half: number }>();
function markerHeight(g: Game, id: Item) {
  if (id === 'lift') return height.lift + g.platformHeight;
  return id === 'case' && g.parcel.kind === 'floor' ? 0.39 : height[id];
}
const reader = () => vaultReader(screen, camera.s);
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
    g.doorLocked ||
    g.guardInside || dist(g.guard, g.pos) > 2.6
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
function doorSill(g: Game) {
  return g.inReceiving || g.transit?.id === 'duct' ? pt(portal.x - receivingOrigin.x, portal.y - receivingOrigin.y) : portal;
}
export function hitsReceiving(g: Game, p: Point) {
  if (!g.receiving || g.inRelay || g.changingFloor) return false;
  // The breaker projects in front of the upper right corner of door 10.
  if (g.warehouseControls && hitsHologram('light', p)) return false;
  return hitsReader(p, receivingReader(g), camera.s);
}
export function hitsVaultReader(g: Game, p: Point) {
  return g.warehouseControls && hitsReader(p, reader(), camera.s);
}
function receivingReader(g: Game) {
  return bayReader(screen(doorSill(g), 1.2), camera.s);
}

// The coloured strip identifies the card, the symbol describes access.
// An open leaf at 10 never grants clearance by itself.
function accessLight(g: Game, id: '09' | '10', p: Point) {
  const state = readerState(g, id);
  const key = id === '09' ? amber : '#65e2ff';
  const color = state === 'blocked' ? red : state === 'locked' ? key :
    state === 'watched' || state === 'scanning' ? amber : mint;
  const r = readerRadius(camera.s);
  c.save();
  c.transform(1, readerSlope, 0, 1, p.x, p.y);
  c.scale(r / 8, r / 8);
  c.fillStyle = '#06141f';
  c.strokeStyle = key + '99';
  c.lineWidth = 1;
  c.beginPath();
  c.roundRect(-8, -9, 16, 18, 4);
  c.fill();
  c.stroke();
  c.lineCap = c.lineJoin = 'round';

  // Follow the face's own rounded corners. Keep the pass colour visible
  // through the gaps between the two animated halves of the rim.
  const pulse = edgePhase(motion.displayTime + (id === '09' ? 1.125 : 2.25),
    id === '09' ? motion.cue('door') : 0);
  const gap = 3.8 - pulse * 2.6;
  c.beginPath();
  for (const side of [-1, 1]) {
    c.moveTo(side * gap, -9);
    c.arcTo(side * 8, -9, side * 8, -5, 4);
    c.arcTo(side * 8, 9, side * 4, 9, 4);
    c.lineTo(side * gap, 9);
  }
  c.strokeStyle = color + '42';
  c.lineWidth = 3 + pulse;
  c.stroke();
  c.strokeStyle = color;
  c.lineWidth = 1.15 + .45 * pulse;
  c.stroke();
  c.lineWidth = .55;
  c.strokeStyle = '#e5fff9';
  c.save();
  c.globalAlpha *= .28 + .65 * pulse;
  c.stroke();
  c.restore();

  c.lineWidth = 1.7;
  c.strokeStyle = c.fillStyle = color;
  c.beginPath();
  if (state === 'watched') {
    c.moveTo(-6, 0);
    c.quadraticCurveTo(0, -8, 6, 0);
    c.quadraticCurveTo(0, 8, -6, 0);
    c.stroke();
    dot(pt(0, 0), 2, color);
  } else if (state === 'blocked') {
    c.arc(0, 0, 5.3, 0, 2 * Math.PI);
    c.moveTo(-3, 0);
    c.lineTo(3, 0);
    c.stroke();
  } else if (state === 'locked') {
    c.arc(0, -1.5, 3, Math.PI, 2 * Math.PI);
    c.stroke();
    c.fillRect(-4.5, -1.5, 9, 6.5);
    dot(pt(0, 1.5), 1.2, '#06141f');
  } else if (state === 'open') {
    c.moveTo(-2, -4);
    c.lineTo(-6, 0);
    c.lineTo(-2, 4);
    c.moveTo(2, -4);
    c.lineTo(6, 0);
    c.lineTo(2, 4);
    c.stroke();
  } else if (state === 'scanning') {
    c.strokeRect(-5, -4, 10, 8);
    const y = 4 * Math.sin(g.time * 10);
    line(pt(-6, y), pt(6, y), mint, 2);
  } else {
    c.moveTo(-4.5, 0);
    c.lineTo(-1.5, 3);
    c.lineTo(4.5, -3);
    c.stroke();
  }
  c.restore();
}

// The back wall is baked into the warehouse. Clip the replacement passage
// and the sliding leaf to the same opening, excluding the fixed jambs.
function inOpening(a: Point, paint: () => void) {
  c.save();
  c.translate(a.x, a.y);
  c.scale(camera.s, camera.s);
  c.transform(1, 0.5, 0, 1, 0, 0);
  c.beginPath();
  c.rect(opening.left, opening.top, opening.width, opening.height);
  c.clip();
  c.transform(1, -0.5, 0, 1, 0, 0);
  paint();
  c.restore();
}

// Composite this into the hall before the actors. The room transition fades
// it with the wall, leaving the real floor visible from the receiving side.
function drawPassage() {
  const a = screen(portal, 1.2);
  const passage = art.receivingPassage;
  inOpening(a, () => {
    const x = -passage.width / 2, y = -passage.height / 2;
    c.fillStyle = '#061221';
    c.fillRect(x, y, passage.width, passage.height);
    c.drawImage(passage, x, y);
  });
}

// From the warehouse the near return of the wall is in front of the
// corridor. Cut back just this face as the sight line crosses the jamb.
function cutDoorWall(amount: number) {
  if (!amount) return;
  const a = screen(portal, 1.2);
  c.save();
  c.translate(a.x, a.y);
  c.scale(camera.s, camera.s);
  c.translate(opening.left + opening.width + 62, -18);
  c.scale(1, 1.65);
  c.globalCompositeOperation = 'destination-out';
  c.globalAlpha = amount;
  const fade = c.createRadialGradient(0, 0, 79, 0, 0, 152);
  fade.addColorStop(0, '#000');
  fade.addColorStop(1, '#0000');
  c.fillStyle = fade;
  c.fillRect(-152, -152, 304, 304);
  c.restore();
}

function drawReceivingDoor(g: Game) {
  const sill = doorSill(g);
  const a = screen(sill, 1.2);
  const opacity = g.doorProgress < 1 ? 1 : doorOpacity(g.doorwayPosition, sill, g.quiet);
  if (!g.watch) {
    accessLight(g, '10', receivingReader(g));
    return;
  }
  const { receivingFrame: frame, receivingLeaf: leaf } = art;
  const s = camera.s;
  const slide = 110 * ease(g.watch.aperture(g.time));
  c.save();
  c.globalAlpha = opacity;
  inOpening(a, () => {
    c.drawImage(leaf, -leaf.width / 2 - slide, -leaf.height / 2 - slide / 2);
  });
  c.drawImage(frame, a.x - frame.width * s / 2, a.y - frame.height * s / 2, frame.width * s, frame.height * s);
  c.restore();
  accessLight(g, '10', receivingReader(g));
}

// Both curb passes use the same local floor pivot. During the return pan
// the receiving floor is still visible in warehouse coordinates.
function drawCurb(room: 'hall' | 'receiving', g: Game, alpha = 1) {
  const img = room === 'hall' ? art.receivingHallCurb : art.receivingWall;
  const offset = room === 'receiving' && !g.inReceiving && !g.changingFloor ? receivingOrigin : pt(0, 0);
  const a = screen(pt(3.5 + offset.x, 3.5 + offset.y));
  const w = img.width * camera.s,
    h = img.height * camera.s;
  c.save();
  c.globalAlpha = alpha;
  c.drawImage(img, a.x - w / 2, a.y - h / 2, w, h);
  c.restore();
}
export function hit(g: Game, p: Point, magnet = false, drag = false) {
  if (g.receivingControls) {
    if (hitsCase(g, p, screen, camera.s)) return 'case';
    const a = screen(receivingRail, 0.7);
    const u = (p.x - a.x) / camera.s;
    const v = (p.y - a.y) / camera.s - u / 2;
    if (!magnet && Math.abs(u) < 101 && Math.abs(v) < 51) return 'rail';
    return;
  }
  if (!g.warehouseControls) return;
  const cell = floor(p);
  const walking = !magnet && vaultFloor(g, cell);
  const vaultTarget = vaultProp(g, p, screen, camera.s);
  if (vaultTarget === 'door') return 'door';
  if (hitsCase(g, p, screen, camera.s)) return 'case';
  const floorDistance = walking ? dist(p, screen(cell)) / camera.s : Infinity;
  let winner: Item | undefined,
    best = Infinity;
  for (const id of items) {
    if (id === 'door') continue;
    if ((!g.canPickUp && id === 'case') || (magnet && !['case', 'cart'].includes(id))) continue;
    if ((id === 'service' && !g.canService) || (id === 'barrel' && !g.canShiftBarrel)) continue;
    const tag = tags.get(id);
    if (id === 'computer' && floorDistance < 13) continue;
    if (tag && Math.abs(tag.x - p.x) < tag.half && Math.abs(tag.y - p.y) < 13) return id;
    if (id === 'computer') {
      if (hitsComputer(p, screen(fixed.computer), camera.s)) return id;
      continue;
    }
    if (walking) continue;
    if (id === 'service' && hitsGrille(p, screen(fixed.service), camera.s)) return id;
    if (id === 'cart') {
      const base = screen(g.cart);
      if (visibleGrip && hitsCartGrip(p, visibleGrip)) return id;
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
    if ((id === 'radio' || id === 'locker' || id === 'light') && hitsHologram(id, p)) return id;
    if (id === 'locker' && dist(p, screen(pt(0.59, 3.79), 1.16)) < Math.max(11, 26 * camera.s)) return id;
    if (score < radius && score < best) {
      winner = id;
      best = score;
    }
  }
  return walking ? vaultTarget : winner;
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
function propDisplay(time: number, item: 'cart' | 'barrel', enabled: boolean) {
  const drum = item === 'barrel';
  const half = drum ? 31 : 37;
  const bend = (x: number) => drum ? -x * x / 175 : 0;
  const band = (w: number, y: number, h: number, color: string) => {
    c.fillStyle = color;
    if (!drum) return c.fillRect(-w, y, 2 * w, h);
    const edge = bend(w);
    c.beginPath();
    c.moveTo(-w, y + edge);
    c.quadraticCurveTo(0, y - edge, w, y + edge);
    c.lineTo(w, y + h + edge);
    c.quadraticCurveTo(0, y + h - edge, -w, y + h + edge);
    c.fill();
  };
  band(half + 2, -13, 27, standby ? '#26333c' : '#69737a');
  band(half + 2, -14, 26, '#101820');
  band(half, -11, 21, '#063039');
  band(half, -11, 4, '#27525a');
  if (!enabled) return;

  const phase = (time * .85) % 1;
  const pitch = 5.5;
  const alpha = c.globalAlpha;
  const pixel = (x: number, y: number, strength: number) => {
    c.globalAlpha = alpha * strength;
    c.fillStyle = '#b7ffea';
    c.fillRect(x - 3, y - 3 + bend(x), 6, 6);
  };
  if (drum) {
    c.save();
    c.translate(0, bend(half));
    activeEdges(item, half, 10);
    c.restore();
    const wave = (time / 1.8) % 1;
    dot(pt(0, 0), 4.5, '#d0fff5');
    c.beginPath();
    c.arc(0, 0, 7 + 11 * wave, 0, Math.PI * 2);
    c.lineWidth = 3;
    c.strokeStyle = '#92ffe3';
    c.globalAlpha *= 1 - wave;
    c.stroke();
    c.globalAlpha = alpha;
    glow(pt(0, 0), 40, '#45ffd54d');
    return;
  }
  activeEdges(item, half, 10);
  const tip = 23;
  for (let i = 0; i < 8; i++) {
    const t = (i + 1) / 8;
    pixel(tip - pitch * (8 - i), 0, .48 + .52 * Math.max(0, 1 - Math.abs(t - phase) * 2.5));
  }
  pixel(tip, 0, 1);
  pixel(tip - pitch, -pitch, 1);
  pixel(tip - pitch, pitch, 1);
  glow(pt(0, 0), 46, '#45ffd539');
}

// Flecks of paint and broken rim scratches stay on the floor when the drum moves.
function barrelScuffs() {
  const { x, y } = fixed.service;
  const floor = (dx: number, dy: number) => screen(pt(x + dx, y + dy), .012);
  const s = camera.s;
  for (const [from, to, offset] of [
    [-.98, -.66, .34], [-.62, -.48, .33], [-.84, -.48, .39],
    [-.87, -.69, -.24], [-.64, -.48, -.23],
  ]) {
    line(floor(from, offset), floor(to, offset), '#241c1bc2', 4 * s);
    line(floor(from, offset + .023), floor(to, offset + .023), standby ? '#68819596' : '#ffe4beae', 2.5 * s);
  }
  for (const [dx, dy] of [[-.83, .37], [-.54, .42], [-.61, -.25]])
    line(floor(dx, dy), floor(dx + .065, dy), standby ? '#693429' : '#b14b31', 4 * s);
}

// The front steel uprights occlude the roller deck and both light spills.
function clipTunnel() {
  const lip = (x: number, z: number) => screen(pt(fixed.tunnel.x + x, fixed.tunnel.y + .5), z);
  c.beginPath();
  for (const p of [lip(-.39, 1.14), lip(.32, 1.14), lip(.32, -.02), lip(-.39, -.02)])
    c.lineTo(p.x, p.y);
  c.closePath();
  c.clip();
}

function tunnelLights(time: number) {
  const lip = (x: number, z: number) => screen(pt(fixed.tunnel.x + x, fixed.tunnel.y + .5), z);
  const s = camera.s;
  c.save();
  clipTunnel();
  const lintel = lip(-.035, .96);
  c.save();
  c.transform(s, .5 * s, 0, s, lintel.x, lintel.y);
  activeEdges('tunnel', 23, 8);
  c.restore();
  // Recessed lamps spill onto the rollers. Leave the existing red ribbon
  // and the steel outline of the opening intact.
  for (const side of [-1, 1]) {
    const a = lip(side * .29 - .035, .81), b = lip(side * .29 - .035, .42);
    line(a, b, '#081a22', 13 * s);
    line(a, b, '#8ee7d6', Math.max(1, 6 * s));
    line(a, lip(side * .14 - .035, .81), '#8ee7d6', Math.max(1, 6 * s));
    glow(b, 44 * s, '#50e9d56a');
  }
  glow(lip(0, .28), 76 * s, '#50e9d554');
  for (const y of [.35, .46, .57]) {
    const roller = (x: number) => screen(pt(fixed.tunnel.x + x, fixed.tunnel.y + y), .09);
    c.globalAlpha = .53 + .40 * Math.cos(time * 4 - y * 13);
    line(roller(-.28), roller(.12), '#9cf4ea', 7 * s);
  }
  c.restore();
}

function cartHints(g: Game, cart: Point, feedback: boolean) {
  if (g.cartRattle) {
    const t = 1 - (g.rattlePhase % 1);
    const handle = screen(cart, 1.66);
    if (feedback && !g.localChase && camera.contains(handle)) {
      c.save();
      label(pt(handle.x - 26, handle.y - 30), 'Грохот · ' + Math.ceil(seconds(g.cartRattle)) + ' с', amber, handle);
      c.restore();
    }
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
const floorMask = document.createElement('canvas'), bayFloorMask = document.createElement('canvas');
const cones = new WeakMap<Guard, { canvas: HTMLCanvasElement; key: string }>();
function prepareFloor(target: HTMLCanvasElement, mask: Uint8ClampedArray, lift: boolean) {
  const w = target.width = roomWidth / 2, h = target.height = roomHeight / 2;
  const ctx = target.getContext('2d')!,
    pixels = ctx.createImageData(w, h);
  const center = world(pt(0, 0));
  for (let i = 0; i < w * h; i++) {
    const v = Math.floor(i / w) * 2,
      u = (i % w) * 2;
    const dz = center.depth - (32 + mask[v * roomWidth + u] / 16);
    const height = dz * 0.5 - (Math.sqrt(3 / 8) * (v - center.v)) / 96;
    if (Math.abs(height) < 0.145) pixels.data[4 * i + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
  if (!lift) return;
  // The mobile deck is absent from the static depth pass.
  ctx.beginPath();
  for (const p of [pt(5.5, 5.5), pt(5.5, 8.5), pt(8.5, 8.5), pt(8.5, 5.5)]) {
    const { u, v } = world(p);
    ctx.lineTo(u / 2, v / 2);
  }
  ctx.fill();
}
function drawSectors(g: Game, bay: boolean) {
  if (g.departing) return;
  for (const npc of g.guards) {
    if (npc.inside !== bay || !npc.drawsSector(g)) continue;
    sightCone(g, npc);
  }
}

function sightCone(g: Game, npc: Guard) {
  const { w, h, x, y, s } = camera;
  const left = w / 2 + x - centerU * s, top = h / 2 + y - camera.pivotV * s;
  const range = npc.rangeFor(g), spread = npc.spreadFor(g);
  const high = npc.aiming(g) || !!(npc.pursuit && !npc.pursuit.lost);
  const key = [
    npc.inside, npc.pos.x, npc.pos.y, npc.heading, range, spread, high,
    g.quiet, !!g.steamLeft, g.open, g.cart.x, g.cart.y, g.barrel.x, g.barrel.y,
  ].join(',');
  let cache = cones.get(npc);
  if (!cache) {
    const canvas = document.createElement('canvas');
    canvas.width = roomWidth / 2;
    canvas.height = roomHeight / 2;
    cones.set(npc, cache = { canvas, key: '' });
  }
  const cone = cache.canvas;
  if (cache.key === key) {
    c.drawImage(cone, left, top, roomWidth * s, roomHeight * s);
    return;
  }
  cache.key = key;
  const layer = cone.getContext('2d')!;
  layer.clearRect(0, 0, cone.width, cone.height);
  layer.save();
  // Cache visibility in the room's projection, independent of camera motion.
  layer.scale(.5, .5);
  const a = world(npc.pos);
  layer.beginPath();
  layer.moveTo(a.u, a.v);
  const cover = npc.inside ? undefined : obstacles(g, true);
  for (let i = -38; i <= 38; i++) {
    const heading = npc.heading + spread * i / 38;
    const dx = Math.sin(heading), dy = Math.cos(heading);
    const d = visibilityDistance(g, dx, dy, cover, npc);
    const b = world(pt(npc.pos.x + dx*d, npc.pos.y + dy*d));
    layer.lineTo(b.u, b.v);
  }
  layer.closePath();
  finishSector(layer, pt(a.u, a.v), range, high, npc.inside ? bayFloorMask : floorMask);
  c.drawImage(cone, left, top, roomWidth * s, roomHeight * s);
}

function finishSector(layer: CanvasRenderingContext2D, a: Point, range: number, high: boolean, mask: HTMLCanvasElement) {
  const color = high ? '#ff3e37' : '#ff994a';
  const grad = layer.createRadialGradient(a.x, a.y, 2, a.x, a.y, 135 * range);
  grad.addColorStop(0, color + 'a0');
  grad.addColorStop(1, color + '23');
  layer.fillStyle = grad;
  layer.fill();
  layer.strokeStyle = color + 'bf';
  layer.lineWidth = 3;
  layer.stroke();
  layer.restore();
  layer.globalCompositeOperation = 'destination-in';
  layer.drawImage(mask, 0, 0);
  layer.globalCompositeOperation = 'source-over';
}
function drawRoute(g: Game) {
  if (g.changingFloor || g.movingLift || g.waitingInside) return;
  let prev = screen(g.pos);
  for (const q of g.route) {
    const now = screen(q);
    c.setLineDash([3, 5]);
    line(prev, now, g.warehouseControls && g.sees(q) ? red : mint, 2.4);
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
  drawSectors(g, false);
  if (trail) {
    for (let i = 1; i < trail.length; i++) line(screen(trail[i - 1]), screen(trail[i]), '#c5a8ffae', 3);
  }
  if (g.optic && !g.guardInside) {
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
  drawNoise(g, false);
}
function drawNoise(g: Game, bay: boolean) {
  if (g.pulse && g.pulse.inside === bay && g.time - g.pulse.t < 0.85) {
    const t = (g.time - g.pulse.t) / 0.85;
    c.save();
    c.globalAlpha *= 1 - t;
    ring(screen(g.pulse.p), 135 * camera.s * g.pulse.r * t, amber);
    c.restore();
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
  const travel = g.shutterTravel;
  return {
    pos: pt(2 - 1.18 * ease((travel - 0.16) / 0.84), 2.52 + 0.26 * ease(travel / 0.24)),
    settled: travel === Number(g.open),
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

const { motion, extractor, breakerGrip, breakerDisplay, hitsHologram, activeEdges, mechanisms, airAndPower, lockerPoint, latch, cartTracks, handleCase, dispatch } =
  makeWorkshop(() => c, camera, screen, line, dot, glow, ring, ease);
// A small off-screen layer keeps the contacts behind the same shelving
// and rails as the feet, without re-masking the entire level every frame.
const contact = document.createElement('canvas');
contact.width = 180;
contact.height = 90;
function groundContact(p: Point, guard: boolean, bay: boolean) {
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
  layer.drawImage(bay ? bayFloorMask : floorMask, (u - 90) / 2, (v - 45) / 2, 90, 45, 0, 0, 180, 90);
  layer.globalCompositeOperation = 'source-over';
  c.drawImage(contact, feet.x - 90 * s, feet.y - 45 * s, 180 * s, 90 * s);
}
// The mesh carries the badge during patrol. Only use the small flat
// counterpart for the hand-off, Ren's scan and the sprite renderer.
function pass(p: Point, tilt: number, ten = false) {
  const unit = Math.max(0.3, 1.5 * camera.s);
  c.save();
  c.translate(p.x, p.y);
  c.rotate(tilt);
  c.scale(unit, unit);
  c.fillStyle = '#091524';
  c.fillRect(-8, -11, 16, 22);
  c.fillStyle = '#bcd4d7';
  c.fillRect(-3, -13, 6, 5);
  c.fillStyle = ten ? '#53def7' : '#ffb332';
  c.fillRect(-6, -7, 12, 16);
  c.fillStyle = '#172535';
  c.fillRect(-6, -3, 12, 3);
  c.fillStyle = '#fff4bd';
  c.fillRect(-4, 5, 8, 2);
  c.restore();
}
function queueActors(queue: ReturnType<typeof depthQueue>, g: Game, bay: boolean, clock: number, reveal: number) {
  for (const npc of g.guards) {
    if (npc.inside === bay) queue.add(npc.pos, () => actor(g, npc, clock));
  }
  if (!g.changingFloor && g.doorProgress === 1 && (bay ? g.inReceiving : g.warehouseControls))
    queue.add(g.pos, () => actor(g, undefined, clock, reveal));
}

function actor(g: Game, npc: Guard | undefined, clock: number, reveal = 0, hallOpacity = 1) {
  const guard = !!npc, second = guard && npc === g.watch;
  const { s, w, h, x, y } = camera;
  const effect = g.effect,
    age = effect ? g.time - effect.t : 10;
  const locker = !guard && effect?.item === 'locker' && age < 0.64;
  if (!guard && g.hidden && !locker) return;
  const entering = locker ? (g.hidden ? ease((age - 0.12) / 0.41) : 1 - ease(age / 0.38)) : 0;
  if (entering >= 1) return;
  const p = npc
    ? npc.pos
    : entering
    ? between(g.pos, fixed.locker, 0.7 * entering)
    : g.doorwayPosition;
  const dir = npc?.heading ?? g.facing;
  const jump = !guard && g.transit?.id === 'rail' ? Math.sin(g.crossingProgress * Math.PI) : 0;
  const z = guard ? 0 : g.platformHeight + 0.94 * jump + g.ladderHeight;
  const at = screen(p, z);
  const riding = !npc && riderOnLift(g);
  if (riding) {
    glow(at, 78 * s, '#030912d6');
    ring(at, 53 * s, mint, 1.35);
  } else if (!locker && (guard || !g.transit)) {
    c.save();
    // Neither room's floor mask spans the entire recess.
    if (!guard && g.doorProgress < 1) {
      const t = g.doorProgress;
      c.globalAlpha *= 1 - ease(Math.min(t, 1 - t) * 5);
    }
    groundContact(p, guard, npc?.inside ?? g.inReceiving);
    c.restore();
  }
  c.save();
  c.globalAlpha *= (1 - entering) * (!guard && g.cloakLeft ? 0.46 + 0.54 * (1 - ease(g.cloakLeft / 0.13)) : 1);
  if (npc && npc.inside === g.inReceiving && !g.inRelay && revealRen(g)) {
    c.globalAlpha *= Math.max(0.55, propOpacity(g.pos, p, 245, 50, g.quiet));
  }
  c.translate(w / 2 + x - centerU * s, h / 2 + y - camera.pivotV * s);
  c.scale(s, s);
  c.imageSmoothingQuality = 'high';
  if (second && spriteActors) c.filter = 'hue-rotate(176deg) saturate(1.7) brightness(1.32)';
  // During a crossing sample the warehouse depth in warehouse coordinates
  // in both directions. The visual anchor stays in the camera's local grid.
  const crossing = !guard && g.doorProgress < 1;
  const foot = crossing && g.inReceiving ? pt(p.x + receivingOrigin.x, p.y + receivingOrigin.y) : p;
  if (foot !== p) c.translate(-receivingOffset.x, -receivingOffset.y);
  actors(c, g, npc, full(foot, z), dir, standby, clock / 1000, reveal, riding ? 0 : hallOpacity);
  c.restore();
  if (g.departing || locker || (!guard && (g.transit || (!g.inRelay && z < -0.5)))) return;
  if (npc) {
    const badge = npc.badge(g);
    if (badge) {
      const pin = badgePoint(p, dir, npc.badgeLift(g));
      if (spriteActors) pass(pin, -.08, badge === '10');
      if (second ? g.watch?.canSteal(g) : g.canPrepareTheft)
        gripEdges('door', pin, 0, 20, 17, second ? '#65e2ff' : amber);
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
  const target = screen(to, g.ladderHeight + (g.quiet ? 1 : 1.32));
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
function paintBackdrop(g: Game, blackOut: number, moving: boolean) {
  const { w, h, s, x, y } = camera;
  const key = [s, x, y, g.optic, blackOut].join(',');
  if (!moving && key === backgroundKey) return;
  backgroundKey = moving ? '' : key;
  const c = backdrop.getContext('2d')!;
  c.imageSmoothingQuality = moving ? 'low' : 'high';
  c.clearRect(0, 0, w, h);
  const origin = pt(w / 2 + x - centerU * s, h / 2 + y - camera.pivotV * s);
  glow(pt(w / 2 + x, h / 2 + y + 416 * s), 835 * s, '#020a13e0', c);
  c.save();
  if (g.optic) c.filter = 'saturate(.6) hue-rotate(18deg)';
  if (blackOut < 1) c.drawImage(roomArt.room, origin.x, origin.y, roomWidth * s, roomHeight * s);
  c.restore();
  if (blackOut) {
    c.globalAlpha = blackOut;
    c.drawImage(roomArt.standby, origin.x, origin.y, roomWidth * s, roomHeight * s);
    for (const p of [fixed.light, fixed.door, fixed.lift]) glow(screen(p, 1), 200 * s, '#fe69452d', c);
  }
  c.globalAlpha = 1;
  c.save();
  c.globalCompositeOperation = 'screen';
  if (blackOut < 1) {
    c.globalAlpha = 1 - blackOut;
    for (const y of [2.91, 3.8, 4.67, 5.55]) glow(screen(pt(0.22, y), 3.12), 137 * s, '#ff632018', c);
    for (const x of [4, 5, 6]) glow(screen(pt(x, 0.32), 3.11), 143 * s, '#17d1ec26', c);
    if (!g.delivery) glow(screen(fixed.case, 1.2), 119 * s, '#ffc15626', c);
    glow(screen(pt(fixed.tunnel.x, fixed.tunnel.y + 0.49), 0.86), 75 * s, '#58e6fc27', c);
  }
  c.restore();
  // Bare metal along the old scrape, running to the previous drum seat.
  // Keep wear on the floor after the drum moves.
  for (const side of [-1, 1]) {
    for (const [a, b, d] of [
      [1.04, 1.31, 0.32],
      [1.35, 1.52, 0.32],
      [1.17, 1.52, 0.38],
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
  if (camera.contains(a)) {
    c.save();
    label(pt(a.x, a.y + 35), 'Коснись пола', mint, a);
    c.restore();
  }
}

// Practical lights follow the meshes in scene.py. The warm lights move
// with the objective. Cool light picks out a handle or threshold in reach.
function lamp(a: Point, b: Point, light: NonNullable<ReturnType<Interactive['light']>>, width = 5, spread = 58) {
  const { tint, alpha, core } = light;
  const s = camera.s;
  c.save();
  c.lineCap = 'round';
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha *= alpha;
  glow(between(a, b, .5), spread * s, tint + 'ae');
  line(a, b, tint + '55', Math.max(3, 2.7 * width * s));
  line(a, b, tint, Math.max(1.6, width * s));
  line(a, b, core, Math.max(.7, width * s * .4));
  c.restore();
}

function gripEdges(id: 'door' | 'rail' | 'case' | 'cabinet', point: Point,
  slope: number, width: number, height: number, tint = mint) {
  const s = camera.s;
  c.save();
  c.transform(s, slope * s, 0, s, point.x, point.y);
  activeEdges(id, width, height, tint);
  c.restore();
}

function caseEdges(p: Point, base: number, size: number) {
  gripEdges('case', screen(pt(p.x, p.y + .335 * size), base + .27 * size), .5,
    29 * size, 14 * size);
}

function fixture(
  g: Game,
  id: Item,
  selected: Item | undefined,
  hint: Hint | undefined,
  aim: string,
  p = g.at(id),
  lever = 0,
) {
  const target = aim === 'magnet' && g.magnetic(id) || hint === id ? id : selected;
  const light = fixtures[id].light(g, motion.cue(id), target, !!hint, p);
  if (!light) return;
  // The travelling handle must not shine through the stack by the lift.
  if (id === 'cart' || (id === 'case' && g.parcel.kind === 'floor')) {
    const { u, v, depth } = world(p, id === 'cart' ? 1.66 : 0.2);
    if (32 + roomDepth[Math.round(v) * roomWidth + Math.round(u)] / 16 < depth - 0.65) return;
  }
  const s = camera.s;
  c.save();
  const strip = (a: Point, b: Point, width = 5, spread = 58) => {
    strips.push({ id, a, b });
    lamp(a, b, light, width, spread);
  };
  const at = (x: number, y: number, z: number) => screen(pt(x, y), z);
  switch (id) {
    case 'case': {
      const home = g.parcel.kind === 'home';
      const size = home ? 1 : 0.69,
        base = home ? 0.99 : 0;
      const front = (x: number, z: number) => at(p.x + x * size, p.y + 0.335 * size, base + z * size);
      strip(front(-0.22, 0.27), front(0.22, 0.27), 6, 88);
      strip(front(0.41, 0.27), at(p.x + 0.44 * size, p.y - 0.26 * size, base + 0.27 * size), 2, 42);
      break;
    }
    case 'lift':
      for (const [x, y] of [
        [5.61, 8.44],
        [8.44, 5.61],
      ])
        strip(at(x - 0.06, y, 1.6 + g.platformHeight), at(x + 0.06, y, 1.6 + g.platformHeight), 10, 85);
      break;
    case 'door':
      if (!g.open) strip(at(1.74, 2.665, 2.208), at(2.26, 2.665, 2.208), 7, 78);
      for (const x of [1.45, 2.55]) strip(at(x, 2.69, 0.2), at(x, 2.69, 2.52), 3.7, 53);
      break;
    case 'cart':
      strip(at(p.x + 0.57, p.y - 0.37, 1.66), at(p.x + 0.57, p.y + 0.37, 1.66));
      strip(at(p.x - 0.55, p.y - 0.37, 1.66), at(p.x - 0.55, p.y + 0.37, 1.66));
      break;
    case 'locker':
      if (!g.hidden && motion.angle < 0.7) {
        strip(lockerPoint(0.23, 0.98, motion.angle, 0.06), lockerPoint(0.23, 1.33, motion.angle, 0.06), 7, 85);
        // Ren can stand directly in front of the latch. Spill light through
        // the top louvre so the locker still reads at arm's length.
        strip(lockerPoint(0.21, 2.1), lockerPoint(0.67, 2.1), 3, 54);
      }
      break;
    case 'radio':
      if (g.radioAt || g.time - g.rangAt < 2.1) break;
      c.globalAlpha *= 0.55;
      strip(at(0.4, 5.68, 1.51), at(0.4, 6.32, 1.51), 5, 65);
      break;
    case 'light': {
      c.globalAlpha *= 0.78;
      const { base, tip } = breakerGrip(lever);
      strip(base, tip, 9, 81);
      break;
    }
    case 'computer':
      strip(at(4.28, .23, 1.19), at(4.76, .23, 1.19), 5, 65);
      break;
    case 'rail':
      if (g.inReceiving) strip(at(p.x-.24, p.y, .99), at(p.x+.24, p.y, .99), 7, 74);
      else strip(at(p.x, p.y-.24, 1.05), at(p.x, p.y+.24, 1.05), 7, 74);
      break;
    case 'tunnel':
      clipTunnel();
      strip(at(p.x - 0.28, p.y + 0.56, 1.04), at(p.x + 0.28, p.y + 0.56, 1.04), 6, 86);
      c.globalAlpha *= light.alpha;
      glow(at(p.x, p.y + 0.55, 0.25), 76 * s, light.tint + '84');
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
  const testing = !power && g.cardCheck === 1;
  const switched = !g.power && g.effect?.item === 'light' ? g.time - g.effect.t : Infinity;
  const backup = g.sensorsArmed ? ease((switched - 0.25) / 0.2) * (1 - ease((switched - 0.55) / 0.7)) : 0;
  const color = ending ? amber : power ? '#ff433a' : '#76ffe1';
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
// The brackets follow the entire lid. Occluders affect only the final pixels.
const grilleEdges = document.createElement('canvas');
grilleEdges.width = 200;
grilleEdges.height = 100;
function grilleHint(id: 'service' | 'duct', pos: Point, alpha = 1) {
  const layer = grilleEdges.getContext('2d')!;
  layer.clearRect(0, 0, 200, 100);
  layer.save();
  layer.transform(1, .5, -1, .5, 100, 50);
  edgePulse(layer, motion.displayTime, 44, 44, mint, motion.cue(id), 'corners');
  layer.restore();
  if (id === 'duct') maskBayGrille(layer);
  else {
    // The curb is drawn dimmer at night. Its silhouette still fully occludes the lid.
    const curb = art.receivingHallCurb;
    const pivot = world(pt(3.5, 3.5)), center = world(pos);
    layer.save();
    layer.globalCompositeOperation = 'destination-out';
    layer.drawImage(curb, 100 + pivot.u - center.u - curb.width / 2, 50 + pivot.v - center.v - curb.height / 2);
    layer.restore();
  }
  const p = screen(pos);
  const s = camera.s;
  c.save();
  c.globalAlpha *= alpha;
  c.drawImage(grilleEdges, p.x - 100*s, p.y - 50*s, 200*s, 100*s);
  c.restore();
}

// Retract the grate before Ren puts a foot on the first rung.
function hatch(g: Game) {
  const size = camera.s*96;
  const p = screen(fixed.service,.047);
  c.save();
  c.transform(size,size*.5,-size,size*.5,p.x,p.y);
  c.fillStyle = '#06101b';
  c.fillRect(-.46,-.46,.92,.92);
  c.strokeStyle = '#7496a3';
  c.lineWidth = .049;
  c.strokeRect(-.46,-.46,.92,.92);
  c.beginPath();
  c.rect(-.44,-.44,.88,.88);
  c.clip();
  c.translate(-.94*ease(g.descent/.1),0);
  for (let i=0;i<8;i++) {
    c.fillStyle = '#78919c';
    c.fillRect(-.44,-.42+i*.11,.88,.046);
  }
  c.fillStyle = '#3a5261';
  c.fillRect(-.036,-.44,.072,.88);
  c.fillRect(.364,-.44,.076,.88);
  c.fillStyle = '#ed9f44';
  c.fillRect(.367,-.196,.069,.392);
  c.restore();
}
function grille(ctx: CanvasRenderingContext2D, open: boolean) {
  function plate(x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  plate(-66, -65, 132, 137, '#071526');
  plate(-63, -63, 126, 126, '#395565');
  plate(-63, -63, 126, 4, '#93b5bc');
  plate(-54, -54, 108, 108, '#06121a');
  if (open) return;
  for (let y = -50; y < 50; y += 14) {
    plate(-50, y, 100, 8, '#193549');
    plate(-50, y, 100, 3, '#618298');
  }
  for (const x of [-60, 55]) for (const y of [-59, 54]) plate(x, y, 5, 5, '#0c2032');
  plate(-26, 49, 52, 16, '#102232');
  plate(-23, 50, 46, 9, '#e07834');
  plate(-23, 50, 46, 3, '#ffcb72');
}
// Use the wall's local plane and depth before drawing the moving glass.
function drawCabinet(g: Game) {
  const a = screen(cardMount.p, cardMount.height), s = camera.s;
  c.save();
  c.translate(a.x,a.y);
  c.transform(-96*s,48*s,0,-117.58*s,0,0);
  c.clip(cabinetMask);
  c.scale(-1/96,-1/117.58);
  c.beginPath();
  c.rect(-35,-49,70,98);
  c.clip();
  if (!g.cabinet.empty) {
    // Suspended laminated pass, contact chip, stripe and serial.
    c.fillStyle = '#d9c9a6';
    c.beginPath();
    c.roundRect(-22,-29,44,61,4);
    c.fill();
    c.fillStyle = '#ce8434';
    c.fillRect(-22,-24,44,11);
    c.fillStyle = '#172831';
    c.fillRect(-22,-13,44,4);
    c.fillRect(-17,0,12,14);
    c.fillStyle = '#e5aa4a';
    c.fillRect(-16,1,10,12);
    c.fillStyle = '#193341';
    c.fillRect(-16,6,10,1);
    c.font = 'bold 18px monospace';
    c.textAlign = 'center';
    c.fillText('09',8,13);
    for(let i=0; i<10; i++) c.fillRect(-16+3.4*i,20,i%3===0 ? 2.5 : 1,7);
    c.fillStyle = '#778d99';
    c.fillRect(-6,-38,12,16);
    c.fillStyle = '#dbe6e6';
    c.fillRect(-4,-37,8,4);
  }
  const cue = motion.cue('cabinet');
  const slide = 100*ease(g.cabinetOpen) + 7*cue*(1-g.cabinetOpen);
  c.translate(0,-slide);
  const glass = c.createLinearGradient(-34,-48,34,48);
  for (const [t,color] of [[0,'#83bdce59'],[.33,'#87d2e136'],[.34,'#c7fcff69'],
    [.42,'#e1ffff50'],[.43,'#5d9bb734'],[1,'#0e354e77']] as const) glass.addColorStop(t,color);
  c.fillStyle = glass;
  c.fillRect(-35,-49,70,98);
  c.strokeStyle = '#84aab5';
  c.lineWidth = 3;
  c.strokeRect(-34,-48,68,96);
  c.fillStyle = '#253943';
  c.fillRect(-35,34,70,14);
  c.fillStyle = '#a1aeb5';
  c.fillRect(-19,36,38,5);
  c.restore();
  if (fixtures.cabinet.ready(g) && !g.cabinet.collecting)
    gripEdges('cabinet', screen(cardMount.p, cardMount.height - .32 * (1 - g.cabinetOpen)), -.5, 23, 11);
  const light = fixtures.cabinet.light(g, cue);
  if (light) {
    // Stay on the handle, or the bottom of the card if the glass is open.
    const y = Math.max(29,38-slide);
    const latch = (x: number) => pt(a.x+x*s, a.y+(y-x*.5)*s);
    c.save();
    const transform = c.getTransform();
    c.translate(a.x,a.y);
    c.transform(-96*s,48*s,0,-117.58*s,0,0);
    c.clip(cabinetMask);
    c.setTransform(transform);
    lamp(latch(-19), latch(19), light, 6, 70);
    c.restore();
  }
}

function sortingLine(g: Game) {
  const s = camera.s;
  if (g.beltProgress < 1) {
    const z = .98 + (g.beltProgress * 4 % 1) * .94;
    line(screen(pt(1.03,-2.27),z),screen(pt(2.97,-2.27),z),'#ffb161bb',s*6);
  }
  drawCabinet(g);
}

function bayEquipment(g: Game) {
  const s = camera.s;
  const fan = screen(fanMount.p, fanMount.height);
  c.save();
  const previous = c.getTransform();
  c.translate(fan.x, fan.y);
  c.transform(-96*s, 48*s, 0, -117.58*s, 0, 0);
  c.clip(fanMask);
  c.setTransform(previous);
  extractor('bay', motion.rotor - g.steamLeft * Math.PI / (2 * fanAsset.speed), standby);
  c.restore();
  sortingLine(g);
  // Light the actual moving switches, strips and monitor glass in their wall planes.
  for (const id of machineIds) {
    const m = machines[id], a = screen(m.panel, m.height);
    const active = id === 'purge' ? !!g.steamLeft : id === 'belt' && g.beltProgress < 1;
    const fixture = fixtures[id];
    const cue = motion.cue(id);
    const light = fixture.light(g, cue);
    const color = active ? amber : fixture.ready(g) ? mint : '#394651';
    const slope = m.face === 'x' ? -.5 : .5;
    c.save();
    c.translate(a.x,a.y);
    c.transform(s, slope*s, 0, s, 0, 0);
    c.fillStyle = color;
    if (id === 'relay') {
      for (let j=0; j<3; j++) {
        c.fillStyle = g.radioCut ? '#303e4d' : (j === Math.floor(g.time*5)%3 ? '#eaffff' : mint);
        c.fillRect(-22+16*j,g.radioCut ? 9 : -9,11,11);
      }
    } else if (id === 'belt') {
      c.fillStyle = active ? '#703415' : '#093a42';
      c.fillRect(-33,-21,66,42);
      c.fillStyle = color;
      for (let j=0; j<4; j++) {
        const width = 17 + 34 * (.5+.5*Math.sin(g.time*4+j*9));
        c.fillRect(-27,-15+8*j,width,4);
      }
    } else if (id === 'purge') {
      c.fillRect(-15,-6,30,12);
      c.fillStyle = '#fcf2d4';
      c.fillRect(active ? 5 : -13+4*cue,-7,8,14);
    } else {
      c.fillRect(-15,20,30,7);
      if (g.cacheEmpty) {
        c.fillStyle = '#071523';
        c.fillRect(-25,-40,50,59);
        c.fillStyle = '#435465';
        c.fillRect(-21,9,42,6);
      }
    }
    if (fixture.ready(g)) {
      if (id === 'cache') c.translate(0, 23);
      activeEdges(id, id === 'belt' ? 34 : 24, id === 'belt' ? 20 : 12);
    }
    c.restore();
    if (light) {
      const y = id === 'cache' ? 23 : id === 'belt' ? 21 : id === 'relay' ? -4 : 0;
      const edge = (x: number) => pt(a.x+x*s, a.y+(y+x*slope)*s);
      lamp(edge(-22), edge(22), light, 6, 78);
    }
  }
  if (g.steamLeft) {
    c.save();
    const at = screen(steamMount.p, steamMount.height);
    const previous = c.getTransform();
    c.translate(at.x, at.y);
    c.transform(-96*s,48*s,0,-117.58*s,0,0);
    c.clip(steamMask);
    c.setTransform(previous);
    c.globalAlpha *= Math.min(1,g.steamLeft*2);
    // Jets follow the physical slots. The visible curtain spans the sight cut.
    const pitch = (steam.to-steam.from)/5;
    for (let j=0; j<5; j++) {
      const y = steam.from+(j+.5)*pitch;
      const base = screen(pt(steam.x,y),.04);
      line(screen(pt(steam.x,y-.17),.04),screen(pt(steam.x,y+.17),.04),'#c4f7ff',5*s);
      glow(base,48*s,'#d7faffc4');
      for (let i=0; i<10; i++) {
        const t = (g.time*1.14+i/10+j*.367)%1;
        const p = screen(pt(steam.x+.09*Math.sin(i*3+t*4),y+.14*t*Math.cos(i*17+j+t*5)), .08+t*2.13);
        c.save();
        c.globalAlpha *= 1-t*t;
        glow(p,(28+68*t)*s,'#ccf1ff97');
        c.restore();
      }
    }
    c.restore();
  }
}
// Bake the floor grille once through the same depth mask as the sight cones.
function makeFloorGrille(open: boolean) {
  const tile = document.createElement('canvas');
  tile.width = 200;
  tile.height = 100;
  const layer = tile.getContext('2d')!;
  layer.setTransform(.69, .345, -.69, .345, 100, 50);
  grille(layer,open);
  layer.resetTransform();
  maskBayGrille(layer);
  return tile;
}
function maskBayGrille(layer: CanvasRenderingContext2D) {
  const { u, v } = world(duct.bay);
  layer.save();
  layer.globalCompositeOperation = 'destination-in';
  layer.drawImage(bayFloorMask, (u - 100) / 2, (v - 50) / 2, 100, 50, 0, 0, 200, 100);
  layer.restore();
}
let floorGrille: HTMLCanvasElement | undefined, openGrille: HTMLCanvasElement | undefined;
function drawReceivingItems(g: Game, aim: string) {
  const s = camera.s;
  drawSectors(g, true);
  drawNoise(g, true);
  if (g.ductKnown) {
    const p = screen(duct.bay);
    const open = g.changingFloor && g.transit?.id === 'duct' ? ease(g.descent/.1) : 0;
    c.save();
    c.translate(p.x,p.y);
    c.scale(s,s);
    if (open) c.drawImage(openGrille ??= makeFloorGrille(true),-100,-50);
    if (open < 1) {
      // Clip the moving portion after depth masking it against the crates.
      if (open) {
        c.transform(1,.5,-1,.5,0,0);
        c.beginPath();
        c.rect(-50,-50,100*(1-open),100);
        c.clip();
        c.transform(.5,-.5,1,1,0,0);
      }
      c.drawImage(floorGrille ??= makeFloorGrille(false),-100,-50);
    }
    c.restore();
  }
  if (g.ductKnown && !g.cargo && !g.changingFloor)
    grilleHint('duct', duct.bay);
  if (g.watch) bayEquipment(g);
  const box = g.parcel;
  const effect = g.inReceiving ? g.effect : undefined;
  const age = effect ? g.time - effect.t : Infinity;
  function parcel(p: Point, z: number) {
    props.get('case')!.draw(p, z, 0.69, true);
    handleCase(p, z, .69, motion.cue('case'));
  }
  if (g.caseInReceiving && box.kind === 'floor') {
    const foot = screen(box.p);
    const light = fixtures.case.light(g, motion.cue('case'), aim === 'magnet' && g.magnetic('case') ? 'case' : g.focus);
    if (light) {
      c.save();
      c.globalAlpha *= light.alpha;
      glow(foot, 112 * s, light.tint + '95');
      ring(foot, 61 * s, light.tint);
      c.restore();
    }
    const drop = effect?.kind === 'drop' ? 0.49 * (1 - ease(age / 0.4)) : 0;
    parcel(box.p, drop);
    if (!drop && g.canPickUp) caseEdges(box.p, 0, .69);
  } else if (g.caseInReceiving && box.kind === 'flight') {
    const f = ease((g.time - box.start - 0.18) / (box.lands - box.start - 0.18));
    const p = between(box.from, box.to, f);
    ring(screen(p), 38 * s, '#0007', 3);
    parcel(p, 0.82 * (1 - f) + 1.55 * Math.sin(f * Math.PI));
  } else if (g.cargo && effect?.item === 'case') {
    const magnet = effect.kind === 'magnet';
    const f = magnet ? ease(age / 0.46) : ease((age - 0.08) / 0.41);
    if (f < 1) parcel(between(effect.q, g.pos, f), 0.52 * f);
  }
  if (!g.inReceiving) return;
  if (aim === 'blink') {
    for (const q of receivingLayout.tiles) if (g.canBlink(q)) ring(screen(q), 43 * s, mint);
  }
  strips.length = 0;
  if (!g.transit) gripEdges('rail', screen(receivingRail, .99), .5, 24, 10);
  fixture(g, 'rail', g.focus, undefined, aim);
  if (g.optic || g.focus === 'rail') {
    for (const q of receivingLandings) ring(screen(q), 40 * s, mint);
  }
}

function drawSky(clock: number, dxRoom: number, dyRoom: number) {
  const { w, h, x, y } = camera;
  c.save();
  c.clearRect(0, 0, w, h);
  c.globalAlpha = 0.8;
  // Distant towers move more slowly than the warehouse.
  const bleed = (camera.zoom - 1) * 0.045;
  const dx = x - dxRoom - (camera.frame.x + camera.frame.width / 2 - w / 2);
  const dy = y - dyRoom - (camera.frame.y + camera.frame.height / 2 - h / 2);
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
}

// Fade whole floors in the same order at a doorway or a vertical connection.
const frontOpacity = (blend: number) => ease((1 - blend) * 2);
const rearOpacity = (blend: number) => ease(blend * 3);

function drawBay(g: Game, clock: number, aim: string, travel: number, bayWeight: number, dxRoom: number, dyRoom: number) {
  const {w,h,s,x,y} = camera;
  c.globalAlpha = rearOpacity(bayWeight);
  c.imageSmoothingQuality = travel ? 'low' : 'high';
  c.drawImage(
    standby ? dimmed.receivingWatch : roomArt.receivingWatch,
    w / 2 + x - centerU * s - dxRoom,
    h / 2 + y - camera.pivotV * s - dyRoom,
    roomWidth * s,
    roomHeight * s,
  );
  c.save();
  c.translate(-dxRoom, -dyRoom);
  if (g.delivery || g.watch) drawReceivingItems(g, aim);
  if (g.inReceiving && !travel) drawRoute(g);
  const queue = depthQueue();
  // Keep the stack in front throughout the climb and the first step
  // out of the recess. Low props elsewhere should also occlude the feet.
  const reveal = g.watch && g.inReceiving && !g.changingFloor
    ? .87 * roomReveal(g, bayDepth) * ease(dist(g.pos, duct.bay)) : 0;
  queueActors(queue, g, true, clock, reveal);
  queue.paint();
  c.restore();
  // The lip belongs to the far floor, behind the doorway and Ren.
  drawCurb('receiving', g, rearOpacity(bayWeight) * (standby ? .6 : 1));
}

const bayToHall = pt(-receivingOffset.x, -receivingOffset.y);

// Align both levels at the active hatch in warehouse coordinates. Render
// each storey as a single layer, with the enclosed riser between them.
function drawLevels(g: Game, clock: number) {
  const bay = g.transit?.id === 'duct';
  const t = ease(g.descent);
  const upper = bay ? roomFrames.bay : roomFrames.hall;
  camera.focus(upper, ventBounds, t, bay ? bayToHall : undefined);
  const { w, h, s } = camera;
  const dx = bay ? bayToHall.x * s : 0, dy = bay ? bayToHall.y * s : 0;
  camera.followDoor(dx,dy);
  // The lower deck is already in warehouse coordinates. The sky tracks
  // that same world camera, including the final frame at the bay hatch.
  drawSky(clock,0,0);
  const anchor = bay ? relay.duct : relay.exit;
  const drawBelow = () => drawVentilation(c,camera,g,motion.rotor,roomArt.ventilation,() => {
    // During the handoff the game changes local rooms halfway down.
    // Keep the projection on the same rung on either side of that tick.
    const p = g.changingFloor ? anchor : ductPosition(g.pos);
    // The upper plate still hides the ladder here. Bring in the lower
    // figure before fading that plate so the torso stays attached.
    if (g.changingFloor) c.globalAlpha *= ease((t-.26)/.13);
    const floor = world(p);
    c.translate(-floor.u,-floor.v);
    actors(c,g,undefined,full(p,relayDepth+g.ladderHeight),
      g.facing,standby,clock/1000,0,1,true);
  });
  if (!g.changingFloor) return drawBelow();

  backgroundKey = '';
  const display = c;
  const layer = (alpha: number, paint: () => void) => {
    if (alpha <= 0) return;
    c = backdrop.getContext('2d')!;
    c.save();
    try {
      c.clearRect(0,0,w,h);
      paint();
    } finally {
      c.restore();
      c = display;
      camera.followDoor(dx,dy);
    }
    c.save();
    c.resetTransform();
    c.globalAlpha = alpha;
    c.drawImage(backdrop,0,0);
    c.restore();
  };
  if (rearOpacity(t) < 1) layer(rearOpacity(t), drawBelow);
  else drawBelow();

  // Fade the upper floor into shadow before revealing the duct below.
  layer(1-ease((t-.345)/.25), () => {
    camera.followDoor(0,0);
    if (bay) {
      drawBay(g,clock,'',0,1,0,0);
      drawReceivingDoor(g);
    } else drawWarehouse(g,clock);
    c.save();
    c.globalCompositeOperation = 'source-atop';
    c.globalAlpha = .93*ease((t-.25)/.21);
    c.fillStyle = '#03101e';
    c.fillRect(0,0,w,h);
    c.restore();
    if (g.ladderHeight < -2.95) return;
    const top = bay ? duct.bay : anchor;
    const foot = screen(top,g.ladderHeight);
    const p = full(top,g.ladderHeight), a = project(p);
    c.save();
    // Only the part of the upper figure above the near rim is visible.
    const lip = screen(top,.047);
    const halfWidth = .92 * 96 * s;
    c.beginPath();
    c.moveTo(lip.x-halfWidth,lip.y-330*s);
    c.lineTo(lip.x+halfWidth,lip.y-330*s);
    c.lineTo(lip.x+halfWidth,lip.y);
    c.lineTo(lip.x,lip.y+halfWidth/2);
    c.lineTo(lip.x-halfWidth,lip.y);
    c.clip();
    c.translate(foot.x,foot.y);
    c.scale(s,s);
    c.translate(-a.u,-a.v);
    // At 10 the depth pass also contains the stack in front of the hatch.
    // At 09 the lip alone replaces the solid floor over the open shaft.
    actors(c,g,undefined,p,g.facing,standby,clock/1000,0,bay ? 1 : 0,false);
    c.restore();
  });
}

export function draw(
  g: Game,
  clock: number,
  selected?: Item,
  aim = '',
  trail?: Point[],
  throwAt?: Point,
  hint?: Hint,
  showAdvice = true,
  feedback = true,
) {
  standby = !g.power;
  motion.update(g, selected, hint, clock);
  // Project the same world seam in both local cameras. Slide along that displacement
  // while Ren takes the single step between the two adjacent floor cells.
  const travel = 1 - g.doorBlend;
  if (g.inRelay || g.changingFloor) return drawLevels(g,clock);
  const bayWeight = g.inReceiving ? 1 - travel : travel;
  const lower = Math.max(0, -g.platformHeight / liftDrop);
  if (bayWeight) camera.focus(roomFrames.hall, roomFrames.bay, bayWeight, receivingOffset);
  else camera.focus(roomFrames.hall, shaftFrame, lower);
  const sign = g.inReceiving ? 1 : -1;
  const dxRoom = sign * receivingOffset.x * camera.s;
  const dyRoom = sign * receivingOffset.y * camera.s;
  const hallOpacity = frontOpacity(bayWeight);
  const cut = ease((bayWeight - .15) / .32);
  // The static background cache is invalid while the camera moves. Render
  // the live warehouse straight into that buffer and composite it once.
  camera.followDoor(0, 0);
  if (travel) {
    const display = c;
    c = backdrop.getContext('2d')!;
    c.save();
    try {
      drawWarehouse(g, clock, selected, aim, trail, throwAt, hint, showAdvice, feedback);
      cutDoorWall(cut);
    } finally {
      c.restore();
      c = display;
    }
  }
  if (g.inReceiving) camera.followDoor(dxRoom, dyRoom);
  drawSky(clock, g.inReceiving ? dxRoom : 0, g.inReceiving ? dyRoom : 0);
  if (g.inReceiving || travel) {
    c.save();
    drawBay(g, clock, aim, travel, bayWeight, g.inReceiving ? 0 : dxRoom, g.inReceiving ? 0 : dyRoom);
    if (travel) {
      c.resetTransform();
      c.globalAlpha = hallOpacity;
      c.drawImage(backdrop, 0, 0);
    }
    c.restore();
    if (g.inReceiving && travel) drawRoute(g);
    const behindDoor = g.doorwayPosition.y < doorSill(g).y;
    if (!behindDoor) drawReceivingDoor(g);
    if (travel) actor(g, undefined, clock, 0, hallOpacity * (1 - cut));
    if (behindDoor) drawReceivingDoor(g);
    if (!travel) sceneSignals(g, showAdvice, feedback);
    return;
  }
  drawWarehouse(g, clock, selected, aim, trail, throwAt, hint, showAdvice, feedback);
  if (!travel) sceneSignals(g, showAdvice, feedback);
}

function drawWarehouse(
  g: Game,
  clock: number,
  selected?: Item,
  aim = '',
  trail?: Point[],
  throwAt?: Point,
  hint?: Hint,
  showAdvice = true,
  feedback = true,
) {
  const { s } = camera;
  const effect = g.effect,
    age = effect ? g.time - effect.t : 10;
  const lever = effect?.item === 'light' ? ease((age - 0.1) / 0.32) : 1;
  const blackOut = g.power ? 1 - lever : lever;
  const emergencyLight = blackOut > 0.5;
  if (standby !== emergencyLight) {
    standby = emergencyLight;
  }
  const moving = c.canvas === backdrop;
  paintBackdrop(g, blackOut, moving);
  if (!moving) {
    c.save();
    c.resetTransform();
    c.drawImage(backdrop, 0, 0);
    c.restore();
  }
  dispatch(g, emergencyLight);
  const reveal = g.inReceiving
    ? 0
    : cutaway(c, g, screen(g.pos), s, standby ? art.behindDark : art.behind);
  c.save();
  airAndPower(g);
  c.globalAlpha = g.power ? Math.min(1, 0.67 + 0.3 * Math.sin(g.time * 3.5) + motion.rattle) : 0.16;
  glow(screen(pt(7, 0.11), 2.13), 64 * s, blackOut ? '#ff2215c0' : '#ff421c65');
  c.restore();
  hydraulics(g);
  liftLayer(g, 'platform');
  strips.length = 0;
  const handlePosition = blackOut + motion.rattle * (1 - 2 * blackOut);
  const displayTime = motion.displayTime;
  mechanisms(g, handlePosition);
  if (g.watch) drawPassage();
  if (g.receiving && g.doorProgress === 1) drawReceivingDoor(g);
  breakerDisplay(g.power);
  barrelScuffs();
  cartTracks(g);
  overlay(g, aim, trail);
  if (!g.delivery) sensorLoop(g, clock);
  tunnelLights(displayTime);
  if (!g.transit) gripEdges('rail', screen(fixed.rail, 1.05), -.5, 24, 10);
  if (g.canService && !g.changingFloor)
    grilleHint('service', fixed.service, ease((g.time - g.barrelMovedAt - .5) / .32));
  for (const id of ['locker', 'radio', 'light', 'computer', 'rail', 'tunnel', 'lift'] as const) {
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
  const queue = depthQueue();
  const { add } = queue;
  const opacity = (p: Point, height: number, width: number) =>
    g.warehouseControls && revealRen(g) ? propOpacity(g.pos, p, height, width, g.quiet) : 1;
  const box = g.parcel;
  if (box.kind === 'home')
    add(fixed.case, () => {
      c.save();
      c.globalAlpha = opacity(fixed.case, 185, 80);
      sprite('case', fixed.case, 0.99);
      if (g.canPickUp) caseEdges(fixed.case, .99, 1);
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
    accessLight(g, '09', reader());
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
    const base = screen(cart);
    const grip = g.cartMoved ? undefined : cartGrip(base, s, p => props.get('cart')!.contains(p, base));
    visibleGrip = grip;
    if (grip) {
      c.translate(grip.x, grip.y);
      c.transform(s, grip.slope * s, 0, Math.max(s, .2), 0, 0);
      propDisplay(displayTime, 'cart', g.canRoll(1));
    }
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
    c.translate(10 * s, -11 * s);
    c.transform(s, -.1 * s, 0, 1.15 * s, 0, 0);
    propDisplay(displayTime, 'barrel', g.canShiftBarrel);
    c.restore();
  });
  if (g.inRelay || g.changingFloor) add(fixed.service, () => hatch(g));
  queueActors(queue, g, false, clock, reveal);
  if (box.kind === 'floor' && !g.caseInReceiving) {
    const drop = effect?.kind === 'drop' ? 1 - ease(age / 0.4) : 0;
    add(box.p, () => {
      c.save();
      c.globalAlpha = opacity(box.p, 62, 55);
      sprite('case', box.p, drop * 0.49, 0.69);
      if (!drop && g.canPickUp) caseEdges(box.p, 0, .69);
      c.restore();
      if (!drop) fixture(g, 'case', selected, hint, aim);
    });
  } else if (box.kind === 'flight' && !g.caseInReceiving) {
    const f = ease((g.time - box.start - 0.18) / (box.lands - box.start - 0.18));
    const p = between(box.from, box.to, f);
    add(p, () => ring(screen(p), 38 * s, '#0007', 3));
    add(box.to, () => sprite('case', p, 0.82 * (1 - f) + 1.55 * Math.sin(f * Math.PI), 0.69));
  }
  if (!g.inReceiving && g.cargo && effect?.item === 'case' && effect.kind === 'use' && age < 0.49) {
    const f = ease((age - 0.08) / 0.41);
    const carried = between(effect.q, g.pos, 0.82 * f);
    add(carried, () =>
      effect.q === fixed.case
        ? sprite('case', carried, 0.99 + 0.25 * f + 0.11 * Math.sin(f * Math.PI), 1 - 0.4 * f)
        : sprite('case', carried, 0.52 * f, 0.69),
    );
  }
  if (!g.inReceiving && g.cargo && effect?.kind === 'magnet' && effect.item === 'case' && t < 1) {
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
  queue.paint();
  if (effect && age < 0.6 && (effect.kind === 'steal' || effect.kind === 'scan')) {
    const steal = effect.kind === 'steal';
    const hand = screen(g.pos, g.quiet ? 0.92 : 1.32);
    const ten = effect.badge === '10';
    const a = steal ? badgePoint(effect.q, ten && g.watch ? g.watch.heading : g.heading) : hand;
    const b = steal ? hand : reader();
    const f = ease((age - 0.06) / 0.39);
    const p = between(a, b, f);
    p.y -= 56 * s * Math.sin(Math.PI * f);
    pass(p, -0.08 - 0.5 * Math.sin(Math.PI * f), ten);
  }
  if (g.receiving) drawCurb('hall', g, standby ? 0.6 : 1);
  liftLayer(g, 'railing');
  if (g.warehouseControls && !g.movingLift && !g.departing) {
    const lamp = screen(pt(5.61, 8.44), 1.6 + g.platformHeight);
    c.save();
    c.transform(s, .5 * s, 0, s, lamp.x, lamp.y);
    c.fillStyle = '#06202c';
    c.fillRect(-21, -16, 42, 32);
    const tint = g.cargo ? amber : mint;
    activeEdges('lift', 21, 14, tint);
    c.fillStyle = tint;
    if (g.cargo) {
      for (let i = 0; i < 3; i++)
        for (const sign of [-1, 1]) c.fillRect(sign * i * 5 - 3, -10 + i * 5, 6, 6);
      c.fillRect(-3, 0, 6, 11);
    } else {
      c.fillRect(-3, -11, 6, 5);
      c.fillRect(-8, -7, 16, 11);
      c.fillRect(-11, 3, 22, 4);
      c.fillRect(-3, 8, 6, 4);
    }
    c.restore();
    strips.push({ id: 'lift', a: pt(lamp.x - 20 * s, lamp.y - 10 * s), b: pt(lamp.x + 20 * s, lamp.y + 10 * s) });
  }
  if (!g.warehouseControls) {
    tags.clear();
    strips.length = 0;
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
  if (!aim) cartHints(g, cart, feedback);
  tags.clear();
  if (g.waitingInside) {
    const tr = g.transit!;
    for (const exit of [tr.from, tr.to]) ring(screen(exit), 57 * s, g.sees(exit) ? red : mint, 2);
    if (showAdvice) label(screen(fixed.tunnel, 1.7), 'В укрытии', mint);
  }
  if (box.kind === 'guard') label(screen(g.guard, 2.77), 'К-17', amber);
  for (const id of items) {
    if (id === 'service' || id === 'barrel' || id === 'door' || (id === 'locker' && g.hidden)) continue;
    if (id === 'case' && (g.inReceiving || !g.canPickUp || g.beforeVault)) continue;
    if ((id === 'rail' || id === 'tunnel') && !aim) {
      if (!g.transit && (g.optic || selected === id)) passageHint(g, id, selected === id);
      continue;
    }
    const a = screen(id === 'cart' ? cart : g.at(id), markerHeight(g, id)),
      target = g.cargo ? id === 'lift' : id === 'case';
    const active = aim === 'magnet' && g.magnetic(id);
    if (aim === 'blink' || !camera.contains(a)) continue;
    const color = active || selected === id ? mint : target ? amber : g.near(id) ? mint : '#baf3ff';
    if (
      active ||
      (id === 'case' && box.kind === 'floor') ||
      (g.optic && aim !== 'magnet')
    ) {
      const b = pt(
        a.x + (id === 'case' && box.kind === 'floor' ? 38 : 0),
        a.y - (id === 'lift' ? -26 : id === 'cart' ? 38 : 24),
      );
      tags.set(
        id,
        label(
          b,
          id === 'case' ? 'К-17' : names[id],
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

function responseAnchor(g: Game, target: ResponseTarget) {
  if (target === '09') return reader();
  if (target === '10') return receivingReader(g);
  if (target === 'ren') return screen(g.pos, g.quiet ? 1.05 : 1.7);
  if (target === 'barrel') {
    const moved = ease((g.time - g.barrelMovedAt - .075) / .52);
    return screen(between(fixed.service, g.barrel, moved), 1.12);
  }
  if (target === 'cabinet') return screen(cardMount.p, cardMount.height);
  if (target === 'relay' || target === 'cache' || target === 'purge' || target === 'belt') {
    const m = machines[target];
    return screen(m.panel, m.height);
  }
  return screen(g.at(target), markerHeight(g, target));
}

function objectResponse(g: Game, feedback: boolean, markers: Point[], timer?: ReturnType<typeof label>) {
  const event = g.response;
  if (!event || event.inside !== g.inReceiving || g.localChase?.grip) return;
  if (event.target === 'radio' && g.radioAt && event.state === 'accepted') return;
  const age = seconds(g.time - event.time);
  if (age >= 1.8) return;
  const a = responseAnchor(g, event.target);
  if (!camera.contains(a)) return;
  const ok = event.state === 'accepted';
  const color = ok ? mint : red;
  const pulse = ease(age / .55);
  c.save();
  c.globalAlpha *= ease((1.8 - age) / .32);
  c.lineCap = c.lineJoin = 'round';
  if (pulse < 1) {
    c.save();
    c.globalAlpha *= 1 - pulse;
    c.beginPath();
    c.arc(a.x, a.y, 10 + 16 * pulse, 0, 2 * Math.PI);
    c.strokeStyle = color;
    c.lineWidth = 2;
    c.stroke();
    c.restore();
  }

  // Pick a short leader that keeps the actor, alert marks and timer readable.
  const text = feedback && !g.localChase ? event.caption : '';
  c.font = '600 12px system-ui';
  const half = text ? c.measureText(text).width / 2 + 19 : 11;
  const f = camera.frame;
  const ren = screen(g.pos, 1.25);
  const options = [
    pt(0, -39), pt(-half - 18, -20), pt(half + 18, -20), pt(0, 40),
    pt(half + 48, 24), pt(-half - 48, 24), pt(0, -80),
  ];
  const choices = options.map(d => pt(
    Math.max(f.x + half + 3, Math.min(f.x + f.width - half - 3, a.x + d.x)),
    Math.max(f.y + 14, Math.min(f.y + f.height - 14, a.y + d.y))));
  const fits = (p: Point) => Math.abs(p.x - a.x) > half + 9 || Math.abs(p.y - a.y) > 24;
  const clear = (p: Point) => fits(p) &&
    (Math.abs(p.x - ren.x) > half + 10 || Math.abs(p.y - ren.y) > Math.max(42, camera.s * 137 + 12)) &&
    (!timer || Math.abs(timer.x - p.x) > half + timer.half + 4 || Math.abs(timer.y - p.y) > 27) &&
    markers.every(m => Math.abs(p.x - m.x) > half + 16 || Math.abs(p.y - m.y) > 28);
  const b = choices.find(clear) ?? choices.find(fits) ?? choices[0];
  line(a, b, color, 1.25);
  c.translate(b.x, b.y);
  c.beginPath();
  c.roundRect(-half, -11, 2 * half, 22, text ? 7 : 11);
  c.fillStyle = '#071621f7';
  c.fill();
  c.strokeStyle = color;
  c.stroke();
  if (text) {
    c.fillStyle = '#f1faff';
    c.textAlign = 'center';
    c.fillText(text, 7, 4);
    c.translate(12 - half, 0);
  }
  if (ok) {
    line(pt(-5, 0), pt(-2, 3), color, 2);
    line(pt(-2, 3), pt(5, -4), color, 2);
  } else if (event.state === 'blocked') {
    line(pt(-5, 0), pt(5, 0), color, 3);
  } else {
    line(pt(-4, -4), pt(4, 4), color, 2);
    line(pt(-4, 4), pt(4, -4), color, 2);
  }
  c.restore();
}

// Draw after room occlusion, in CSS pixels. These annotations never enter the
// fixture hit map. A clipped signal points back towards its source on zoom.
function sceneSignals(g: Game, showAdvice: boolean, feedback: boolean) {
  if (!g.started || g.departing) return;
  const f = camera.frame;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const markers: Point[] = [];
  c.save();
  for (const npc of g.guards) {
    if (npc.inside !== g.inReceiving) continue;
    const state = guardSignal(g, npc);
    if (!state) continue;
    const head = screen(npc.pos, 2.12);
    const anchor = pt(head.x, head.y - 17);
    if (!camera.contains(anchor) && !npc.pursuit && !npc.suspicion) continue;
    const b = pt(clamp(anchor.x, f.x + 17, f.x + f.width - 17),
      clamp(anchor.y, f.y + 17, f.y + f.height - 17));
    const overlap = markers.find(other => dist(other, b) < 31);
    if (overlap) b.x = overlap.x + (overlap.x < f.x + f.width / 2 ? 32 : -32);
    markers.push(b);
    const search = state === 'search' || state === 'cover';
    const urgent = state === 'chase' || state === 'grip';
    const color = urgent ? '#ff6255' : search ? '#ff9e43' : '#ffe062';
    c.save();
    if (dist(anchor, b) > 2) {
      const d = dist(head, b);
      line(b, between(b, head, Math.min(1, 21 / d)), color, 2);
    }
    const progress = state === 'grip' ? npc.pursuit!.grip / gripTime :
      state === 'suspicion' ? npc.suspicion : 1;
    dot(b, 14, '#07131ff5');
    if (urgent) dot(b, 10, color);
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(b.x, b.y, 12, 0, Math.PI * 2);
    c.strokeStyle = '#39404a';
    c.stroke();
    if (search) c.setLineDash([4.7, 4.7]);
    c.beginPath();
    c.arc(b.x, b.y, 12, -Math.PI / 2, Math.PI * (2 * Math.min(1, progress) - .5));
    c.strokeStyle = color;
    c.stroke();
    if (state === 'radio' || state === 'cover') {
      dot(b, 2, color);
      c.setLineDash([]);
      c.lineWidth = 1.6;
      for (const side of [0, Math.PI]) {
        for (const radius of [5, 8]) {
          c.beginPath();
          c.arc(b.x, b.y, radius, side - .8, side + .8);
          c.stroke();
        }
      }
    } else {
      c.font = '900 17px system-ui';
      c.textAlign = 'center';
      c.fillStyle = urgent ? '#220f12' : color;
      c.fillText(urgent ? '!' : '?', b.x, b.y + 6);
    }
    if (state === 'grip') {
      const feet = screen(g.pos);
      ring(feet, 24, '#230f14', 5);
      ring(feet, 24, color, 2.5);
      if (showAdvice && camera.contains(feet)) label(pt(feet.x, feet.y + 32), 'Вырвись!', color);
    }
    c.restore();
  }

  let timerBox: ReturnType<typeof label> | undefined;
  const timer = diagnosticLabel(g);
  if (timer) {
    const source = g.inReceiving ? screen(receivingDoor.room, 1.5) : screen(pt(4.52, .23), 1.19);
    const x = clamp(source.x, f.x + 55, f.x + f.width - 55);
    let y = clamp(source.y - 42, f.y + 17, f.y + f.height - 17);
    if (markers.some(p => Math.abs(p.x - x) < 70 && Math.abs(p.y - y) < 31))
      y = y > f.y + 52 ? y - 34 : y + 34;
    const color = g.diagnosticSeconds <= 3 ? amber : mint;
    const point = pt(x, y);
    line(point, between(point, source, Math.min(1, 48 / dist(point, source))), color);
    if (camera.contains(source)) dot(source, 3, color);
    const box = label(point, timer, color);
    timerBox = box;
    const left = box.x - box.half + 6;
    line(pt(left, box.y + 10), pt(left + (2 * box.half - 12) * g.diagnosticLeft / diagnosticDuration, box.y + 10), color, 2);
  }
  c.restore();
  const requested = g.crossingRequested ? '10' : g.queued?.id === 'door' ? '09' :
    g.cabinet.collecting ? 'cabinet' : g.machineOrder;
  if (requested && !g.localChase) {
    const target = responseAnchor(g, requested);
    const radius = 13 + 2 * Math.sin(g.time * 8);
    c.save();
    c.strokeStyle = '#baf7ff';
    c.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const start = Math.PI * (.5 * i + .15);
      c.beginPath();
      c.arc(target.x, target.y, radius, start, start + .65);
      c.stroke();
    }
    c.restore();
  }
  objectResponse(g, feedback, markers, timerBox);
  if (g.watch && (!g.inReceiving || g.localChase || g.time < g.reportUntil)) dialogue(g, timerBox);
}

function dialogue(g: Game, timer?: ReturnType<typeof label>) {
  const chase = g.localChase;
  if (chase?.grip) return;
  const caller = g.reportBy ? g.watch! : g.patrolGuard;
  const line = g.time < g.reportUntil && caller.inside === g.inReceiving
    ? { second: g.reportBy, text: g.radioSender !== undefined ? 'К десятой!' : 'На помощь!' }
    : chase?.reaction && !chase.lost && !chase.backup
    ? { second: chase !== g.pursuit, text: 'Стоять!' }
    : g.reportingMissingPass && !g.inReceiving ? { second: false, text: 'Где мой пропуск?! Тревога!' }
    : chase ? undefined : g.watch!.speech(g.time);
  if (!line || g.locked || g.ascending) return;
  const a = screen(line.second ? g.watch!.pos : g.guard, 2.85);
  const x = Math.max(camera.frame.x + 12, Math.min(camera.frame.x + camera.frame.width - 12, a.x));
  const theft = g.watch!.canSteal(g) || g.canPrepareTheft;
  const top = camera.frame.y + 42;
  const offset = chase || g.reportingMissingPass ? 34 : theft ? 56 : 0;
  let y = Math.max(top, Math.min(camera.frame.y + camera.frame.height - 8, a.y - offset));
  c.save();
  c.font = '600 13px system-ui';
  const w = c.measureText(line.text).width + 22;
  const frame = camera.frame;
  const leftEdge = frame.x + 7, rightEdge = frame.x + frame.width - w - 7;
  let left = Math.max(leftEdge, Math.min(rightEdge, x - w / 2));
  // Leave the terminal readable when a call and a countdown coincide.
  if (timer && Math.abs(y - 21 - timer.y) < 33 && Math.abs(left + w / 2 - timer.x) < w / 2 + timer.half + 6) {
    const side = timer.x > x ? timer.x - timer.half - w - 7 : timer.x + timer.half + 7;
    if (side >= leftEdge && side <= rightEdge && x >= side && x <= side + w) left = side;
    else y = timer.y - 15 >= top ? timer.y - 15 : timer.y + 55;
  }
  const tip = Math.max(left + 10, Math.min(left + w - 10, x));
  c.fillStyle = '#081827f5';
  c.strokeStyle = line.second ? '#60deea' : '#f69a72';
  c.lineWidth = 1.25;
  c.beginPath();
  c.roundRect(left, y - 36, w, 29, 9);
  c.fill();
  c.stroke();
  c.fillStyle = c.strokeStyle;
  c.beginPath();
  c.moveTo(tip - 5, y - 7);
  c.lineTo(tip + 5, y - 7);
  c.lineTo(x, y);
  c.fill();
  c.fillStyle = '#fff';
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.fillText(line.text, left + 11, y - 21);
  c.restore();
}
