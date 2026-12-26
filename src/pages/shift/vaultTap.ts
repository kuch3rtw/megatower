import { heightUnit } from './projection';
import { opening } from './occlusion';
import { clear, dist, fixed, pt, vault, type Game, type Point } from '../../entities/shift';

export const readerPost = pt(2.57, 2.69);
type Screen = (p: Point, z?: number) => Point;

export function vaultFloor(g: Game, cell: Point) {
  if (!g.started || !g.zone.warehouse) return false;
  if (g.vault.open && cell.x === 2 && cell.y === 3) return true;
  return vault(cell) && clear(g, cell) && (g.vault.open || vault(g.player.pos) || vault(g.player.route.at(-1) ?? g.player.pos));
}

// A tap right on the sill straddles both rows. Higher up the empty
// doorway, leave the centre of the new walkable tile (0,1) free for movement.
export function doorwayStep(
  g: Game,
  cell: Point,
  tap: Point,
  screen: Screen,
  scale: number,
  paused: boolean,
) {
  if (!g.vault.open) return;
  const sill = screen(fixed.door);
  const u = Math.abs(tap.x - sill.x) / scale;
  const v = (sill.y - tap.y) / scale;
  const sillTap = u + 2 * Math.abs(v) <= 31;
  const gap = cell.x === 0 && cell.y === 1 && u < 36 && v > 0 && v < 268;
  if (!sillTap && !gap) return;
  const from = paused ? g.player.route.at(-1) ?? g.player.pos : g.player.pos;
  return pt(2, from.x <= 3 && from.y < fixed.door.y ? 3 : 2);
}

// caseDepth.png projects to |x| <= 73 and |y| + .45|x| <= 71 around
// the body centre. Include the lower latches above (-1,-2) and leave
// the sides of that floor tile free. Padding is in room render pixels.
export function hitsCase(g: Game, tap: Point, screen: Screen, scale: number) {
  if (!g.cargo.canPickUp) return false;
  const home = g.cargo.parcel.kind === 'home';
  const size = home ? 1 : 0.69;
  const center = screen(g.targets.at('case'), (home ? 0.99 : 0) + 0.255 * size);
  const u = Math.abs(tap.x - center.x) / scale;
  const v = Math.abs(tap.y - center.y) / scale;
  return u <= 73 * size + 9 && v + u * 0.45 <= 71 * size + 8;
}

// The two reader faces share their size and slope with accessLight.
export const readerSlope = .5;
export const readerRadius = (scale: number) => Math.max(7, Math.min(12, 31 * scale));
// At overview scale the icon has a minimum size. Keep its left edge
// clear of the door centre while moving along the same wall plane.
function readerCenter(door: Point, mount: Point, scale: number) {
  const offset = Math.max(0, door.x + readerRadius(scale) + 1 - mount.x);
  return pt(mount.x + offset, mount.y + readerSlope * offset);
}
export function vaultReader(screen: Screen, scale: number) {
  return readerCenter(screen(fixed.door), screen(readerPost, 1.55), scale);
}
export function bayReader(door: Point, scale: number) {
  return readerCenter(door, pt(door.x + 35 * scale, door.y + 52 * scale), scale);
}

export function hitsReader(tap: Point, center: Point, scale: number) {
  const x = tap.x - center.x, y = tap.y - center.y;
  const r = readerRadius(scale);
  // Match the rounded corners, without extending into the adjacent leaf.
  const dx = Math.max(0, Math.abs(x) - .5 * r);
  const dy = Math.max(0, Math.abs(y - readerSlope * x) - .625 * r);
  return Math.hypot(dx, dy) <= .5 * r;
}

// The visible front sits slightly ahead of the shutter's floor pivot.
export function hitsVaultLeaf(g: Game, p: Point, screen: Screen, scale: number) {
  if (g.vault.open || g.vault.shutterTravel !== 0) return false;
  const foot = screen(pt(2, 2.665));
  const x = (p.x - foot.x) / scale;
  const z = ((foot.y - p.y) / scale + x * readerSlope) / heightUnit;
  return Math.abs(x) <= 57 && z >= .08 && z <= 2.52;
}

// Invert the same slant and clipping rectangle used to draw door 10.
export function hitsReceivingLeaf(p: Point, center: Point, scale: number) {
  const x = (p.x - center.x) / scale;
  const y = (p.y - center.y) / scale - readerSlope * x;
  return x >= opening.left && x < opening.left + opening.width &&
    y >= opening.top && y < opening.top + opening.height;
}

// Over navigable floor use the visible controls, without the padding used
// outside the vault. Dimensions are in the unscaled warehouse render.
export function vaultProp(g: Game, tap: Point, screen: Screen, scale: number) {
  // The yellow rail sits between the centres of (2, 0) and (3, 0).
  if (dist(tap, screen(fixed.rail, 1.07)) < 30 * scale) return 'rail';
  if (g.zone.warehouse && hitsReader(tap, vaultReader(screen, scale), scale)) return 'door';
}
