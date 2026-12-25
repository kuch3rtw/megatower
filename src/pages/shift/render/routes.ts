import { walkTrace, destinationRadius } from '../../../shared/ren/walk';
import { tunnelRisk } from '../tunnel';
import { floorExample, firstCell, lastCell, fixed, dist, type Game, type AimFlash, pt, type Point } from '../../../entities/shift';
import { PatrolPreview } from '../preview';
import type { SurfaceLayer } from './surface';
import type { PaintLayer } from './paint';
import type { ConesLayer } from './cones';

export type RoutesLayer = ReturnType<typeof createRoutesLayer>;

export function createRoutesLayer(surfaceLayer: SurfaceLayer, paintLayer: PaintLayer, conesLayer: ConesLayer) {
  const { screen, red, mint, camera, amber, between, output } = surfaceLayer;
  const { line, ring, dot, glow, label } = paintLayer;
  const { drawSectors } = conesLayer;

  function drawRoute(g: Game) {
    if (g.ventilation.changingFloor || g.lift.moving || g.passages.waitingInside) return;
    if (g.passages.transit?.hold) {
      ring(screen(fixed.tunnel), 52*camera.s, mint);
      return;
    }
    const end = walkTrace(output.c, screen(g.player.pos), g.player.route, screen,
      q => g.zone.warehouse && g.vision.sees(q) ? red : mint);
    if (g.passages.transit?.id === 'tunnel') {
      const exit = g.passages.transit.to;
      ring(screen(exit), 52 * camera.s, tunnelRisk(g, exit) ? red : mint, 2);
      if (g.player.route.length === 1) return;
    }
    if (end) ring(end,destinationRadius * camera.s,mint);
  }
  const preview = new PatrolPreview();
  function overlay(g: Game, aim: string, trail?: Point[], previewing = false) {
    const s = camera.s;
    drawSectors(g, false);
    if (trail) {
      for (let i = 1; i < trail.length; i++) line(screen(trail[i - 1]), screen(trail[i]), '#c5a8ffae', 3);
    }
    if (g.equipment.optic && !g.patrolGuard.inside) {
      const next = preview.read(g);
      for (let i = 0; i < next.length; i++) {
        const p = screen(next[i]);
        dot(p, i % 4 === 0 ? 3 : 2, amber);
      }
      ring(screen(next.at(-1)!), 43 * s, amber);
      if (g.zone.warehouse && !g.player.quiet)
        ring(screen(g.player.pos), 135 * s * (Math.round(g.player.pos.y) === 5 ? 3.3 : 1.75), '#65d7fa9c');
    }
    if (g.zone.warehouse) {
      output.c.save();
      if (previewing) output.c.globalAlpha *= .3;
      drawRoute(g);
      output.c.restore();
    }
    if (aim === 'blink') {
      for (let x = firstCell; x <= lastCell; x++)
        for (let y = firstCell; y <= lastCell; y++) {
          const q = pt(x, y);
          if (g.equipment.canBlink(q)) {
            const a = screen(q);
            ring(a, s * 49, mint);
            dot(a, 3, mint);
          }
        }
    }
    drawNoise(g, false);
  }
  function drawNoise(g: Game, bay: boolean) {
    if (g.events.pulse && g.events.pulse.inside === bay && g.time - g.events.pulse.t < 0.85) {
      const t = (g.time - g.events.pulse.t) / 0.85;
      output.c.save();
      output.c.globalAlpha *= 1 - t;
      ring(screen(g.events.pulse.p), 135 * camera.s * g.events.pulse.r * t, amber);
      output.c.restore();
    }
  }
  let lastShot: AimFlash | undefined;
  let flashStart = 0;
  function targeting(g: Game, clock: number) {
    if (g.aim.fired !== lastShot) {
      lastShot = g.aim.fired;
      flashStart = clock;
    }
    const flash = g.aim.fired && clock - flashStart < 170 ? g.aim.fired : undefined;
    if (!flash && (g.patrol.mode !== 'aim' || g.outcome)) return;
    const from = flash?.from ?? g.patrolGuard.pos,
      to = flash?.to ?? g.player.pos;
    const reach = Math.min(0.95 / Math.max(0.01, dist(from, to)), 0.75);
    const muzzle = g.hatch.searchingBelow
      ? screen(fixed.service, 0.12)
      : screen(pt(from.x + (to.x - from.x) * reach, from.y + (to.y - from.y) * reach), 1.65);
    const target = screen(to, g.ventilation.ladderHeight + (g.player.quiet ? 1 : 1.32));
    if (flash) {
      output.c.save();
      output.c.globalAlpha = 1 - (clock - flashStart) / 170;
      line(muzzle, target, '#fff3bb', 3);
      glow(muzzle, 37, '#ffb444');
      dot(muzzle, 5, '#fff9cd');
      glow(target, 46, '#ff5037');
      dot(target, 4, '#ffffff');
      output.c.restore();
      return;
    }
    const r = 7 + 16 * Math.min(1, g.aim.shot / g.aim.aimDuration);
    line(muzzle, target, '#ff262950', 5);
    line(muzzle, target, '#ff8880', 1.25);
    glow(muzzle, 10, '#ff342a');
    dot(target, 2.5, '#ff4036');
    output.c.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      output.c.moveTo(target.x + Math.cos(a) * (r + 4), target.y + Math.sin(a) * (r + 4));
      output.c.lineTo(target.x + Math.cos(a) * r, target.y + Math.sin(a) * r);
      output.c.arc(target.x, target.y, r, a, a + Math.PI / 2);
    }
    output.c.strokeStyle = '#510e19';
    output.c.lineWidth = 3;
    output.c.stroke();
    output.c.strokeStyle = '#ff7465';
    output.c.lineWidth = 1.6;
    output.c.stroke();
  }
  function boltArc(g: Game, target?: Point) {
    const b = g.equipment.bolt;
    if (!b && !target) return;
    const from = b?.from ?? g.player.pos,
      to = b?.to ?? target!;
    const at = (t: number) => screen(between(from, to, t), (1 - t) * (1.56 + 3.9 * t) + 0.06);
    if (!b) {
      const color = g.equipment.canThrowTo(to) ? mint : red;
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
  function firstStep(clock: number) {
    const a = screen(floorExample);
    const size = Math.max(9, 43 * camera.s) * (1 + 0.24 * (1 + Math.sin(clock * 0.004)));
    ring(a, size, '#07161f', 3);
    ring(a, size, mint, 1.6);
    dot(a, 4, '#07161f');
    dot(a, 2.7, mint);
    if (camera.contains(a)) {
      output.c.save();
      label(pt(a.x, a.y + 35), 'Коснись пола', mint, a);
      output.c.restore();
    }
  }

  return { drawNoise, drawRoute, overlay, firstStep, boltArc, targeting };
}
