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
