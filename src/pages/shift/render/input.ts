import { fixed, receivingRail, dist, Game, items, pt, type Item, type Point } from '../../../entities/shift';
import { hitsCase, hitsReader, vaultFloor, vaultProp } from '../vaultTap';
import { hitsRack, hitsGrille, hitsCart, hitsCartGrip, hitsComputer } from '../projection';
import type { GeometryLayer } from './geometry';
import type { SurfaceLayer } from './surface';
import type { WorkshopLayer } from './workshop';
import type { AssetsLayer } from './assets';
import type { CargoLayer } from './cargo';

export type InputLayer = ReturnType<typeof createInputLayer>;

type Inputs = {
  geometryLayer: GeometryLayer;
  surfaceLayer: SurfaceLayer;
  workshopLayer: WorkshopLayer;
  assets: AssetsLayer;
  cargoLayer: CargoLayer;
};

export function createInputLayer(inputs: Inputs) {
  const { badgePoint, reader, receivingReader, tags, strips, stripDistance, markerHeight, picking } = inputs.geometryLayer;
  const { floor, camera, screen } = inputs.surfaceLayer;
  const { hitsHologram } = inputs.workshopLayer;
  const { inFrontOfRail } = inputs.assets;
  const { passageMarker } = inputs.cargoLayer;

  function hitsCard(g: Game, p: Point) {
    if (
      !g.started ||
      g.player.hidden ||
      g.passages.transit ||
      !g.zone.warehouse ||
      g.vault.hasCard ||
      g.vault.doorLocked ||
      g.patrolGuard.inside || dist(g.patrolGuard.pos, g.player.pos) > 2.6
    )
      return false;
    const badge = badgePoint(g.patrolGuard.pos, g.patrolGuard.heading, g.reader.cardCheck);
    if (!g.theft.canPrepareTheft && !g.reader.cardCheck && vaultFloor(g, floor(p))) return false;
    const radius = Math.max(14, 58 * camera.s);
    return (
      dist(p, badge) < radius ||
      (g.theft.canPrepareTheft && dist(p, screen(g.patrolGuard.pos, 1.42)) < Math.max(12, 72 * camera.s)) ||
      (g.reader.cardCheck > 0 && dist(p, reader()) < radius)
    );
  }
  function hitsReceiving(g: Game, p: Point) {
    if (!g.receiving || g.ventilation.inside || g.ventilation.changingFloor) return false;
    // The breaker projects in front of the upper right corner of door 10.
    if (g.zone.warehouse && hitsHologram('light', p)) return false;
    return hitsReader(p, receivingReader(g), camera.s);
  }
  function hitsVaultReader(g: Game, p: Point) {
    return g.zone.warehouse && hitsReader(p, reader(), camera.s);
  }
  function hit(g: Game, p: Point, magnet = false, drag = false) {
    if (g.zone.receiving) {
      if (hitsCase(g, p, screen, camera.s)) return 'case';
      const a = screen(receivingRail, 0.7);
      const u = (p.x - a.x) / camera.s;
      const v = (p.y - a.y) / camera.s - u / 2;
      if (!magnet && Math.abs(u) < 101 && Math.abs(v) < 51) return 'rail';
      return;
    }
    if (!g.zone.warehouse) return;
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
      if ((!g.cargo.canPickUp && id === 'case') || (magnet && !['case', 'cart'].includes(id))) continue;
      if ((id === 'service' && !g.props.canService) || (id === 'barrel' && !g.props.canShiftBarrel)) continue;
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
        const base = screen(g.props.cart);
        if (picking.visibleGrip && hitsCartGrip(p, picking.visibleGrip)) return id;
        if (hitsCart(p, base, camera.s, magnet || drag)) {
          // The chassis occupies its own blocked cell even when the lift
          // stack overlaps it. Do not extend that exception to the load.
          if ((cell.x === g.props.cart.x && cell.y === g.props.cart.y) || !inFrontOfRail(p)) return id;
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
      const a = screen(g.targets.at(id), markerHeight(g, id)),
        b = screen(g.targets.at(id), id === 'lift' ? g.lift.platformHeight : 0);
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

  return { hit, hitsCard, hitsReceiving, hitsVaultReader };
}
