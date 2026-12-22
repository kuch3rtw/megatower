import { clear, dist, fixed, pt, vault, type Game, type Point } from './game';

export const readerPost = pt(2.57, 2.69);
type Screen = (p: Point, z?: number) => Point;

export function vaultFloor(g: Game, cell: Point) {
  if (!g.started || !g.warehouseControls) return false;
  if (g.open && cell.x === 2 && cell.y === 3) return true;
  return vault(cell) && clear(g, cell) && (g.open || vault(g.pos) || vault(g.route.at(-1) ?? g.pos));
}

// A tap right on the sill straddles both rows. Higher up the empty
// doorway, the inverse projection can land in the gap outside the room.
export function doorwayStep(
  g: Game,
  cell: Point,
  tap: Point,
  screen: Screen,
  scale: number,
  paused: boolean,
) {
  if (!g.open) return;
  const sill = screen(fixed.door);
  const u = Math.abs(tap.x - sill.x) / scale;
  const v = (sill.y - tap.y) / scale;
  const sillTap = u + 2 * Math.abs(v) <= 31;
  const gap = cell.x === 0 && cell.y === 1 && u < 48 && v > 0 && v < 268;
  if (!sillTap && !gap) return;
  const from = paused ? g.route.at(-1) ?? g.pos : g.pos;
  return pt(2, from.x <= 3 && from.y < fixed.door.y ? 3 : 2);
}

// caseDepth.png projects to |x| <= 73 and |y| + .45|x| <= 71 around
// the body centre. Include the lower latches above (-1,-2) and leave
// the sides of that floor tile free. Padding is in room render pixels.
export function hitsCase(g: Game, tap: Point, screen: Screen, scale: number) {
  if (!g.canPickUp) return false;
  const home = g.parcel.kind === 'home';
  const size = home ? 1 : 0.69;
  const center = screen(g.at('case'), (home ? 0.99 : 0) + 0.255 * size);
  const u = Math.abs(tap.x - center.x) / scale;
  const v = Math.abs(tap.y - center.y) / scale;
  return u <= 73 * size + 9 && v + u * 0.45 <= 71 * size + 8;
}

// Over navigable floor use the visible controls, without the padding used
// outside the vault. Dimensions are in the unscaled warehouse render.
export function vaultProp(g: Game, tap: Point, screen: Screen, scale: number) {
  // The yellow rail sits between the centres of (2, 0) and (3, 0).
  if (dist(tap, screen(fixed.rail, 1.07)) < 30 * scale) return 'rail';
  if (g.canScanCard && dist(tap, screen(readerPost, 1.55)) < 17 * scale) return 'door';
}
