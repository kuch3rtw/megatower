import { onSign, receivingSign } from '../receiving-sign';
import { fixtures, type InteractionId, fixed, receivingRail, dist, Game, items, pt, type Item, type Point } from '../../../entities/shift';
import { hitsCase, hitsReader, hitsReceivingLeaf, hitsVaultLeaf, vaultFloor, vaultProp } from '../vaultTap';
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
  const { wallTarget, hitsHologram } = inputs.workshopLayer;
  const { hitsLiftStack, props } = inputs.assets;
  const { passageMarker } = inputs.cargoLayer;

  function hitGuard(g: Game, p: Point): 'patrol' | 'watch' | false {
    if ((g.passages.transit && !g.passages.waitingInside) || g.ventilation.inside || g.door10.progress < 1) return false;
    let best = 1, selected: 'patrol' | 'watch' | false = false;
    for (const npc of g.guards) {
      if (npc.inside !== g.door10.inside || npc.crossing || npc.pursuit?.crossing) continue;
      const top = screen(npc.pos, 2.05), bottom = screen(npc.pos, .58);
      let score = stripDistance(p, top, bottom) / Math.max(10, 47 * camera.s);
      if (npc.badge(g)) {
        const pin = badgePoint(npc.pos, npc.heading, npc.badgeLift(g));
        score = Math.min(score, dist(p, pin) / Math.max(11, 48 * camera.s));
      }
      if (score < best) {
        best = score;
        selected = npc === g.watch ? 'watch' : 'patrol';
      }
    }
    return selected;
  }
  function hitsReceiving(g: Game, p: Point) {
    if (!g.receiving || g.ventilation.inside || g.ventilation.changingFloor) return false;
    if (!g.door10.inside && g.door10.progress === 1) {
      const sign = receivingSign(screen, camera.s);
      if (onSign(p, sign)) return true;
    }
    // The breaker projects in front of the upper right corner of door 10.
    if (g.zone.warehouse && hitsHologram('light', p)) return false;
    if (hitsReader(p, receivingReader(g), camera.s)) return true;
    return !!g.watch && !g.watch.aperture(g.time) &&
      hitsReceivingLeaf(p, screen(inputs.geometryLayer.doorSill(g), 1.2), camera.s);
  }
  function hitsVaultReader(g: Game, p: Point) {
    return g.zone.warehouse && hitsReader(p, reader(), camera.s);
  }
  // null masks controls behind scenery. The tap resolver still checks the floor.
  function hit(g: Game, p: Point, magnet = false): Item | null | undefined {
    if (g.zone.receiving) {
      if (hitsCase(g, p, screen, camera.s)) return 'case';
      const a = screen(receivingRail, 0.7);
      const u = (p.x - a.x) / camera.s;
      const v = (p.y - a.y) / camera.s - u / 2;
      if (!magnet && Math.abs(u) < 101 && Math.abs(v) < 51) return 'rail';
      return;
    }
    if (!g.zone.warehouse) return;
    if (g.cargo.carried && !magnet && !g.lift.moving && !g.lift.departing &&
        dist(p, inputs.geometryLayer.liftPanel(g)) <= Math.max(12, 32 * camera.s)) return 'lift';
    const wall = wallTarget(p);
    if (wall === 'locker' && inputs.assets.lockerCovered(p)) return null;
    if (wall === null || (wall && !magnet)) return wall;
    const base = picking.cartBase ?? screen(g.props.cart);
    const cart = hitsCart(p, base, camera.s) && props.get('cart')?.contains(p, base);
    if (!cart && hitsLiftStack(p)) return null;
    const cell = floor(p);
    const walking = !magnet && vaultFloor(g, cell);
    const vaultTarget = vaultProp(g, p, screen, camera.s);
    if (vaultTarget === 'door') return 'door';
    // The parked shutter must not steal taps on the floor or the locker.
    if (!magnet && hitsVaultLeaf(g, p, screen, camera.s)) return 'door';
    if (hitsCase(g, p, screen, camera.s)) return 'case';
    const floorDistance = walking ? dist(p, screen(cell)) / camera.s : Infinity;
    let winner: Item | undefined,
      best = Infinity;
    for (const id of items) {
      if (id === 'locker' && inputs.assets.lockerCovered(p)) continue;
      if (id === 'door' || id === 'lift') continue;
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
        if (cart || (picking.visibleGrip && hitsCartGrip(p, picking.visibleGrip))) return id;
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
        const radius = Math.max(9, 18 * camera.s);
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
        b = screen(g.targets.at(id));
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
      const radius = Math.max(14, 75 * camera.s);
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

  // A tap on a hologram or an overlapping tile still points to the physical control.
  function itemPin(g: Game, id: InteractionId | '10', fallback: Point): Point {
    if (id === '10') return screen(inputs.geometryLayer.doorSill(g), 1.8);
    const mount = fixtures[id].def.mount;
    if (mount) return screen(mount.p, mount.height);
    switch (id) {
      case 'locker': return inputs.workshopLayer.lockerPoint(.23, 1.16, undefined, .06);
      case 'light': return inputs.workshopLayer.breakerGrip(g.props.power ? 0 : 1).handle;
      case 'lift': return inputs.geometryLayer.liftPanel(g);
      case 'case': return screen(g.targets.at(id), g.cargo.parcel.kind === 'home' ? 1.245 : .18);
      case 'door': return screen(fixed.door, 1.9);
      case 'cart': return screen(g.props.cart, 1.48);
      case 'barrel': return screen(g.props.barrel, 1.1);
      case 'radio': return screen(pt(.4, 6), 1.51);
      case 'computer': return screen(pt(4.52, .23), 1.19);
      case 'rail': return screen(g.targets.at(id), 1.03);
      case 'service': return screen(fixed.service, .07);
      case 'tunnel': {
        const rack = g.targets.at(id);
        return screen(pt(rack.x, rack.y + .56), 1.04);
      }
      default: return fallback;
    }
  }

  return { hit, hitGuard, hitsReceiving, hitsVaultReader, itemPin };
}
