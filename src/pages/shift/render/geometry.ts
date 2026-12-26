import { portal, receivingOrigin, Game, pt, type Item, type Point } from '../../../entities/shift';
import { bayReader, vaultReader } from '../vaultTap';
import { badgeOffset } from '../motion';
import { cartGrip } from '../projection';
import type { SurfaceLayer } from './surface';

export type GeometryLayer = ReturnType<typeof createGeometryLayer>;

export function createGeometryLayer(surfaceLayer: SurfaceLayer) {
  const { height, screen, camera } = surfaceLayer;

  // The visible strips also act as touch targets, including handles
  // offset from the centre of their object.
  const strips: { id: Item; a: Point; b: Point }[] = [];
  function stripDistance(p: Point, a: Point, b: Point) {
    const x = b.x - a.x,
      y = b.y - a.y;
    const t = Math.min(1, Math.max(0, ((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y || 1)));
    return Math.hypot(p.x - a.x - x * t, p.y - a.y - y * t);
  }
  const picking: { cartBase?: Point; visibleGrip?: ReturnType<typeof cartGrip> } = {};
  const tags = new Map<Item, { x: number; y: number; half: number }>();
  function markerHeight(g: Game, id: Item) {
    if (id === 'lift') return height.lift + g.lift.platformHeight;
    return id === 'case' && g.cargo.parcel.kind === 'floor' ? 0.39 : height[id];
  }
  const liftPanel = (g: Game) => screen(pt(8.44, 8.44), .63 + g.lift.platformHeight);
  const reader = () => vaultReader(screen, camera.s);
  // Same scale and local axes as the character shader. Leave a generous
  // touch radius for the guard's sway and for the smaller sprite fallback.
  function badgePoint(p: Point, heading: number, check = 0) {
    const [x, y, z] = badgeOffset(check);
    const c = Math.cos(heading),
      s = Math.sin(heading);
    return screen(pt(p.x + (c * x + s * y) * 0.0119, p.y + (c * y - s * x) * 0.0119), z * 0.0119);
  }
  function doorSill(g: Game) {
    return g.door10.inside || g.passages.transit?.id === 'duct' ? pt(portal.x - receivingOrigin.x, portal.y - receivingOrigin.y) : portal;
  }
  function receivingReader(g: Game) {
    return bayReader(screen(doorSill(g), 1.2), camera.s);
  }

  return {
    badgePoint, liftPanel, reader, receivingReader, tags, strips, stripDistance, markerHeight, picking,
    doorSill,
  };
}
