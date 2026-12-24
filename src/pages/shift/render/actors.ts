import { type Guard, fixed, receivingOrigin, Game, pt, type Point } from '../../../entities/shift';
import { depthQueue, propOpacity, revealRen, riderOnLift } from '../occlusion';
import { centerU } from '../projection';
import type { SurfaceLayer } from './surface';
import type { PaintLayer } from './paint';
import type { ConesLayer } from './cones';
import type { AssetsLayer } from './assets';
import type { GeometryLayer } from './geometry';
import type { FixturesLayer } from './fixtures';

export type ActorsLayer = ReturnType<typeof createActorsLayer>;

type Inputs = {
  surfaceLayer: SurfaceLayer;
  paintLayer: PaintLayer;
  conesLayer: ConesLayer;
  assets: AssetsLayer;
  geometryLayer: GeometryLayer;
  fixturesLayer: FixturesLayer;
};

export function createActorsLayer(inputs: Inputs) {
  const { assets } = inputs;
  const { world, screen, camera, mint, ease, between, receivingOffset, full, amber, output } = inputs.surfaceLayer;
  const { glow, ring } = inputs.paintLayer;
  const { bayFloorMask, floorMask } = inputs.conesLayer;
  const { badgePoint } = inputs.geometryLayer;
  const { gripEdges } = inputs.fixturesLayer;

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
    output.c.drawImage(contact, feet.x - 90 * s, feet.y - 45 * s, 180 * s, 90 * s);
  }
  // The mesh carries the badge during patrol. Only use the small flat
  // counterpart for the hand-off, Ren's scan and the sprite renderer.
  function pass(p: Point, tilt: number, ten = false) {
    const unit = Math.max(0.3, 1.5 * camera.s);
    output.c.save();
    output.c.translate(p.x, p.y);
    output.c.rotate(tilt);
    output.c.scale(unit, unit);
    output.c.fillStyle = '#091524';
    output.c.fillRect(-8, -11, 16, 22);
    output.c.fillStyle = '#bcd4d7';
    output.c.fillRect(-3, -13, 6, 5);
    output.c.fillStyle = ten ? '#53def7' : '#ffb332';
    output.c.fillRect(-6, -7, 12, 16);
    output.c.fillStyle = '#172535';
    output.c.fillRect(-6, -3, 12, 3);
    output.c.fillStyle = '#fff4bd';
    output.c.fillRect(-4, 5, 8, 2);
    output.c.restore();
  }
  function queueActors(queue: ReturnType<typeof depthQueue>, g: Game, bay: boolean, clock: number, reveal: number) {
    for (const npc of g.guards) {
      if (npc.inside === bay) queue.add(npc.pos, () => actor(g, npc, clock));
    }
    if (!g.ventilation.changingFloor && g.door10.progress === 1 && (bay ? g.door10.inside : g.zone.warehouse))
      queue.add(g.player.pos, () => actor(g, undefined, clock, reveal));
  }

  function actor(g: Game, npc: Guard | undefined, clock: number, reveal = 0, hallOpacity = 1) {
    const guard = !!npc, second = guard && npc === g.watch;
    const { s, w, h, x, y } = camera;
    const effect = g.events.effect,
      age = effect ? g.time - effect.t : 10;
    const locker = !guard && effect?.item === 'locker' && age < 0.64;
    if (!guard && g.player.hidden && !locker) return;
    const entering = locker ? (g.player.hidden ? ease((age - 0.12) / 0.41) : 1 - ease(age / 0.38)) : 0;
    if (entering >= 1) return;
    const p = npc
      ? npc.pos
      : entering
      ? between(g.player.pos, fixed.locker, 0.7 * entering)
      : g.door10.doorwayPosition;
    const dir = npc?.heading ?? g.player.facing;
    const jump = !guard && g.passages.transit?.id === 'rail' ? Math.sin(g.passages.progress * Math.PI) : 0;
    const z = guard ? 0 : g.lift.platformHeight + 0.94 * jump + g.ventilation.ladderHeight;
    const at = screen(p, z);
    const riding = !npc && riderOnLift(g);
    if (riding) {
      glow(at, 78 * s, '#030912d6');
      ring(at, 53 * s, mint, 1.35);
    } else if (!locker && (guard || !g.passages.transit)) {
      output.c.save();
      // Neither room's floor mask spans the entire recess.
      if (!guard && g.door10.progress < 1) {
        const t = g.door10.progress;
        output.c.globalAlpha *= 1 - ease(Math.min(t, 1 - t) * 5);
      }
      groundContact(p, guard, npc?.inside ?? g.door10.inside);
      output.c.restore();
    }
    output.c.save();
    output.c.globalAlpha *= (1 - entering) * (!guard && g.equipment.cloakLeft ? 0.46 + 0.54 * (1 - ease(g.equipment.cloakLeft / 0.13)) : 1);
    if (npc && npc.inside === g.door10.inside && !g.ventilation.inside && revealRen(g)) {
      output.c.globalAlpha *= Math.max(0.55, propOpacity(g.player.pos, p, 245, 50, g.player.quiet));
    }
    output.c.translate(w / 2 + x - centerU * s, h / 2 + y - camera.pivotV * s);
    output.c.scale(s, s);
    output.c.imageSmoothingQuality = 'high';
    if (second && assets.spriteActors) output.c.filter = 'hue-rotate(176deg) saturate(1.7) brightness(1.32)';
    // During a crossing sample the warehouse depth in warehouse coordinates
    // in both directions. The visual anchor stays in the camera's local grid.
    const crossing = !guard && g.door10.progress < 1;
    const foot = crossing && g.door10.inside ? pt(p.x + receivingOrigin.x, p.y + receivingOrigin.y) : p;
    if (foot !== p) output.c.translate(-receivingOffset.x, -receivingOffset.y);
    assets.actors(output.c, g, npc, full(foot, z), dir, output.standby, clock / 1000, reveal, riding ? 0 : hallOpacity);
    output.c.restore();
    if (g.lift.departing || locker || (!guard && (g.passages.transit || (!g.ventilation.inside && z < -0.5)))) return;
    if (npc) {
      const badge = npc.badge(g);
      if (badge) {
        const pin = badgePoint(p, dir, npc.badgeLift(g));
        if (assets.spriteActors) pass(pin, -.08, badge === '10');
        if (second ? g.watch?.canSteal(g) : g.theft.canPrepareTheft)
          gripEdges('door', pin, 0, 20, 17, second ? '#65e2ff' : amber);
      }
    } else {
      const a = pt(at.x, at.y - 294 * s);
      output.c.fillStyle = mint;
      output.c.beginPath();
      output.c.moveTo(a.x - 5, a.y - 3);
      output.c.lineTo(a.x + 5, a.y - 3);
      output.c.lineTo(a.x, a.y + 3);
      output.c.fill();
    }
  }

  return { queueActors, actor, pass };
}
