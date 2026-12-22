// Dimetric camera of the warehouse and its depth pass.
export const roomWidth = 1680,
  roomHeight = 2440;
export const centerU = 790,
  centerV = 1340;
export type Point = { x: number; y: number; z: number };
const heightUnit = 96 * Math.sqrt(1.5);
export function project({ x, y, z }: Point) {
  const [w, h, cx, cy, cz] = [roomWidth, roomHeight, 3.5, 3, 1.45];
  return {
    u: w / 2 + 96 * (x - cx - y + cy),
    v: h / 2 + 48 * (x - cx + y - cy) - heightUnit * (z - cz),
    depth: 40 - Math.sqrt(3 / 8) * (x - cx + y - cy) - 0.5 * (z - cz),
  };
}

// Both depth passes store (camera distance - 32) * 16. The shaft pass
// is a crop of the 896px B1 render, registered to the warehouse camera.
export type DepthPass = {
  u: number;
  v: number;
  width: number;
  height: number;
  pixels: Uint8ClampedArray;
};
export function ladderOrigin(center: Point) {
  const { u, v } = project(center);
  return { u: u - 448 + 408, v: v - 448 + 224 };
}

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

export function hitsRack(tap: Pixel, base: Pixel, scale: number) {
  const u = (tap.x - base.x) / scale;
  const v = (tap.y - base.y) / scale;
  const sill = 48 - Math.abs(u) / 2;
  return u >= -104 && u <= 86 && v >= sill - heightUnit * 1.22 && v <= sill + 16;
}

// Two walkable cell centres project onto the crate's front and lid.
// Leave their middle free for walking. A horizontal drag can still start
// anywhere on the load, and a tap on the chassis pushes it as before.
export function hitsCart(tap: Pixel, base: Pixel, scale: number, whole = false) {
  const u = Math.abs(tap.x - base.x) / scale;
  const v = (tap.y - base.y) / scale;
  const inside = u <= 102 && v >= -247 + u / 2 && v <= 54 - u / 2;
  const chassis = u + 2 * Math.abs(v) <= 96;
  const grip = u >= 48 && u <= 86 && v <= -155;
  return inside && (whole || chassis || grip);
}
