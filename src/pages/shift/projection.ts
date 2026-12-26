import { architecture } from '../../entities/shift';

// Dimetric camera of the warehouse and its depth pass.
export const roomWidth = 1680,
  roomHeight = 2440;
export const centerU = 790,
  centerV = 1340;
export type Point = { x: number; y: number; z: number };
export const heightUnit = 96 * Math.sqrt(1.5);
export function project({ x, y, z }: Point) {
  const [w, h, cx, cy, cz] = [roomWidth, roomHeight, 3.5, 3, 1.45];
  return {
    u: w / 2 + 96 * (x - cx - y + cy),
    v: h / 2 + 48 * (x - cx + y - cy) - heightUnit * (z - cz),
    depth: 40 - Math.sqrt(3 / 8) * (x - cx + y - cy) - 0.5 * (z - cz),
  };
}

// All three rooms store (camera distance - 32) * 16 in their own local frame.
export type DepthPass = {
  u: number;
  v: number;
  width: number;
  height: number;
  pixels: Uint8ClampedArray;
};
// Two visible faces of the open frame meet at the outside corner. In the 2:1
// projection their bottom edges rise by half a pixel per horizontal pixel.
// Stop short of the far upright so the floor immediately behind it stays tappable.
type Pixel = { x: number; y: number };
// Flatten the slanted desk front. Only the displays and the two keyboards
// are controls. The drawers and the aisle in front stay free for walking.
export function hitsComputer(tap: Pixel, base: Pixel, scale: number) {
  const u = (tap.x - base.x) / scale;
  const v = (tap.y - base.y) / scale - u / 2;
  return (u >= -116 && u <= 68 && v >= -196 && v <= -100) || (u >= -124 && u <= 42 && v > -100 && v <= -68);
}

// The lid spans just under one floor tile in the 2:1 projection.
export function hitsGrille(tap: Pixel, center: Pixel, scale: number) {
  return Math.abs(tap.x - center.x) + 2 * Math.abs(tap.y - center.y) <= 92 * scale;
}

export function hitsRack(tap: Pixel, base: Pixel, scale: number) {
  const u = (tap.x - base.x) / scale;
  const v = (tap.y - base.y) / scale;
  const sill = 48 - Math.abs(u) / 2;
  return u >= -104 && u <= 86 && v >= sill - heightUnit * 1.22 && v <= sill + 16;
}

// Unproject the static surface relative to the blue stack by the lift.
// The floor behind the stack projects onto different cells.
const [x, , y] = architecture.rooms.hall.high[0];
const liftStack = project({ x, y, z: 0 });
export function onLiftStack(u: number, v: number, depth: number) {
  const dz = liftStack.depth - depth, dv = v - liftStack.v;
  const along = dv / 384 + Math.sqrt(3 / 8) * dz;
  const across = (u - liftStack.u) / 192;
  const height = .5 * dz - Math.sqrt(3 / 8) * dv / 96;
  return height > .07 && Math.abs(along + across) <= .55 && Math.abs(along - across) <= .55;
}

// Broad phase only. Keep the two adjacent floor centres (u = ±96)
// clear of the chassis. The rendered depth mask decides visibility.
export function hitsCart(tap: Pixel, base: Pixel, scale: number) {
  const u = Math.abs(tap.x - base.x) / scale;
  const v = (tap.y - base.y) / scale;
  return u <= 90 && v >= -247 + u / 2 && v <= 54 - u / 2;
}

// The display is mounted on the chassis, never on the load.
export function cartGrip(base: Pixel, scale: number, visible: (p: Pixel) => boolean) {
  for (const [u, v, slope] of [[-44, -9, .5], [48, -5, -.5]]) {
    const center = { x: base.x + u * scale, y: base.y + v * scale };
    if (visible(center)) {
      const width = Math.max(16, 86 * scale);
      const limit = 2 * (96 - Math.abs(u)) * scale - .1;
      return { ...center, slope, width: Math.min(width, Math.max(12, limit)) };
    }
  }
}

export function hitsCartGrip(p: Pixel, grip: NonNullable<ReturnType<typeof cartGrip>>) {
  const x = p.x - grip.x, y = p.y - grip.y;
  return Math.hypot(x, y) <= Math.min(7, grip.width / 2) ||
    (Math.abs(x) <= grip.width / 2 && Math.abs(y - grip.slope * x) <= Math.max(4, grip.width * .22));
}

// The swinging door reaches furthest towards the camera at 45 degrees.
// A surface nearer than its top outer corner hides even the open leaf.
export const lockerHinge = { x: .535, y: 3.56, z: 0 };
const nearestLocker = project({ ...lockerHinge, x: lockerHinge.x + .889 * Math.SQRT2, z: 2.4 }).depth;
export function inFrontOfLocker(sample: number) {
  return 32 + sample / 16 < nearestLocker - 1 / 32;
}
