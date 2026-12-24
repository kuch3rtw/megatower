import { clear, firstCell, lastCell, fixed, dist, Game, seconds, pt, otherSide, type Point } from '../../../entities/shift';
import { roomWidth } from '../projection';
import type { Prop } from './assets';
import type { SurfaceLayer } from './surface';
import type { WorkshopLayer } from './workshop';
import type { PaintLayer } from './paint';
import type { AssetsLayer } from './assets';
import type { GeometryLayer } from './geometry';

export type CargoLayer = ReturnType<typeof createCargoLayer>;

type Inputs = {
  surfaceLayer: SurfaceLayer;
  workshopLayer: WorkshopLayer;
  paintLayer: PaintLayer;
  assets: AssetsLayer;
  geometryLayer: GeometryLayer;
};

export function createCargoLayer(inputs: Inputs) {
  const { assets } = inputs;
  const { screen, camera, amber, mint, world, ease, height, red, output } = inputs.surfaceLayer;
  const { activeEdges, handleCase, motion } = inputs.workshopLayer;
  const { dot, glow, line, label, ring, shield } = inputs.paintLayer;
  const { props } = assets;
  const { tags } = inputs.geometryLayer;

  function propDisplay(time: number, item: 'cart' | 'barrel', enabled: boolean) {
    const drum = item === 'barrel';
    const half = drum ? 31 : 37;
    const bend = (x: number) => drum ? -x * x / 175 : 0;
    const band = (w: number, y: number, h: number, color: string) => {
      output.c.fillStyle = color;
      if (!drum) return output.c.fillRect(-w, y, 2 * w, h);
      const edge = bend(w);
      output.c.beginPath();
      output.c.moveTo(-w, y + edge);
      output.c.quadraticCurveTo(0, y - edge, w, y + edge);
      output.c.lineTo(w, y + h + edge);
      output.c.quadraticCurveTo(0, y + h - edge, -w, y + h + edge);
      output.c.fill();
    };
    band(half + 2, -13, 27, output.standby ? '#26333c' : '#69737a');
    band(half + 2, -14, 26, '#101820');
    band(half, -11, 21, '#063039');
    band(half, -11, 4, '#27525a');
    if (!enabled) return;

    const phase = (time * .85) % 1;
    const pitch = 5.5;
    const alpha = output.c.globalAlpha;
    const pixel = (x: number, y: number, strength: number) => {
      output.c.globalAlpha = alpha * strength;
      output.c.fillStyle = '#b7ffea';
      output.c.fillRect(x - 3, y - 3 + bend(x), 6, 6);
    };
    if (drum) {
      output.c.save();
      output.c.translate(0, bend(half));
      activeEdges(item, half, 10);
      output.c.restore();
      const wave = (time / 1.8) % 1;
      dot(pt(0, 0), 4.5, '#d0fff5');
      output.c.beginPath();
      output.c.arc(0, 0, 7 + 11 * wave, 0, Math.PI * 2);
      output.c.lineWidth = 3;
      output.c.strokeStyle = '#92ffe3';
      output.c.globalAlpha *= 1 - wave;
      output.c.stroke();
      output.c.globalAlpha = alpha;
      glow(pt(0, 0), 40, '#45ffd54d');
      return;
    }
    activeEdges(item, half, 10);
    const tip = 23;
    for (let i = 0; i < 8; i++) {
      const t = (i + 1) / 8;
      pixel(tip - pitch * (8 - i), 0, .48 + .52 * Math.max(0, 1 - Math.abs(t - phase) * 2.5));
    }
    pixel(tip, 0, 1);
    pixel(tip - pitch, -pitch, 1);
    pixel(tip - pitch, pitch, 1);
    glow(pt(0, 0), 46, '#45ffd539');
  }

  // Flecks of paint and broken rim scratches stay on the floor when the drum moves.
  function barrelScuffs() {
    const { x, y } = fixed.service;
    const floor = (dx: number, dy: number) => screen(pt(x + dx, y + dy), .012);
    const s = camera.s;
    for (const [from, to, offset] of [
      [-.98, -.66, .34], [-.62, -.48, .33], [-.84, -.48, .39],
      [-.87, -.69, -.24], [-.64, -.48, -.23],
    ]) {
      line(floor(from, offset), floor(to, offset), '#241c1bc2', 4 * s);
      line(floor(from, offset + .023), floor(to, offset + .023), output.standby ? '#68819596' : '#ffe4beae', 2.5 * s);
    }
    for (const [dx, dy] of [[-.83, .37], [-.54, .42], [-.61, -.25]])
      line(floor(dx, dy), floor(dx + .065, dy), output.standby ? '#693429' : '#b14b31', 4 * s);
  }

  // The front steel uprights occlude the roller deck and both light spills.
  function clipTunnel() {
    const lip = (x: number, z: number) => screen(pt(fixed.tunnel.x + x, fixed.tunnel.y + .5), z);
    output.c.beginPath();
    for (const p of [lip(-.39, 1.14), lip(.32, 1.14), lip(.32, -.02), lip(-.39, -.02)])
      output.c.lineTo(p.x, p.y);
    output.c.closePath();
    output.c.clip();
  }

  function tunnelLights(time: number) {
    const lip = (x: number, z: number) => screen(pt(fixed.tunnel.x + x, fixed.tunnel.y + .5), z);
    const s = camera.s;
    output.c.save();
    clipTunnel();
    const lintel = lip(-.035, .96);
    output.c.save();
    output.c.transform(s, .5 * s, 0, s, lintel.x, lintel.y);
    activeEdges('tunnel', 23, 8);
    output.c.restore();
    // Recessed lamps spill onto the rollers. Leave the existing red ribbon
    // and the steel outline of the opening intact.
    for (const side of [-1, 1]) {
      const a = lip(side * .29 - .035, .81), b = lip(side * .29 - .035, .42);
      line(a, b, '#081a22', 13 * s);
      line(a, b, '#8ee7d6', Math.max(1, 6 * s));
      line(a, lip(side * .14 - .035, .81), '#8ee7d6', Math.max(1, 6 * s));
      glow(b, 44 * s, '#50e9d56a');
    }
    glow(lip(0, .28), 76 * s, '#50e9d554');
    for (const y of [.35, .46, .57]) {
      const roller = (x: number) => screen(pt(fixed.tunnel.x + x, fixed.tunnel.y + y), .09);
      output.c.globalAlpha = .53 + .40 * Math.cos(time * 4 - y * 13);
      line(roller(-.28), roller(.12), '#9cf4ea', 7 * s);
    }
    output.c.restore();
  }

  function cartHints(g: Game, cart: Point, feedback: boolean) {
    if (g.props.rattle) {
      const t = 1 - (g.props.rattlePhase % 1);
      const handle = screen(cart, 1.66);
      if (feedback && !g.chase.local && camera.contains(handle)) {
        output.c.save();
        label(pt(handle.x - 26, handle.y - 30), 'Грохот · ' + Math.ceil(seconds(g.props.rattle)) + ' с', amber, handle);
        output.c.restore();
      }
      glow(handle, (70 + 45 * t) * camera.s, '#ffb23891');
      for (let i = 0; i < 2; i++) {
        const radius = (0.5 * i + t) % 1;
        ring(handle, (39 + 76 * radius) * camera.s, '#ffcf83ad', 1.25);
      }
    }
    const dir = g.player.queued?.id === 'cart' ? g.player.queued.dir : 0;
    if (dir) {
      const a = screen(cart, 1.8),
        b = screen(pt(cart.x + dir, cart.y), 1.8);
      output.c.save();
      output.c.translate(b.x, b.y);
      output.c.rotate(Math.atan2(b.y - a.y, b.x - a.x));
      output.c.shadowColor = '#061521';
      output.c.shadowBlur = 4;
      line(pt(-dist(a, b) + 6, 0), pt(0, 0), mint, 2.6);
      for (const dy of [-1, 1]) line(pt(-7, dy * 5), pt(0, 0), mint, 2.6);
      output.c.restore();
    }
    if (!g.started || g.player.hidden || !g.equipment.optic || cart.x !== g.props.cart.x) return;
    if (g.vision.coveredByCart(g.player.pos)) shield(screen(g.player.pos, 2.3));
    for (let x = firstCell; x <= lastCell; x++)
      for (let y = firstCell; y <= lastCell; y++) {
        const p = pt(x, y);
        if (clear(g, p) && dist(p, g.player.pos) > 0.6 && g.vision.coveredByCart(p)) shield(screen(p));
      }
  }
  function sprite(name: Prop, p: Point, z = 0, size = 1) {
    props.get(name)!.draw(p, z, size);
    if (name === 'case') {
      const { u, v, depth } = world(p, z + 0.6 * size);
      if (32 + assets.roomDepth[Math.round(v) * roomWidth + Math.round(u)] / 16 >= depth - 0.16) {
        handleCase(p, z, size, z > 1 ? 1 : motion.cue('case'));
      }
    }
  }
  // Lift off the seal first, then slide along the outside of the left wall.
  function gatePose(g: Game) {
    const travel = g.vault.shutterTravel;
    return {
      pos: pt(2 - 1.18 * ease((travel - 0.16) / 0.84), 2.52 + 0.26 * ease(travel / 0.24)),
      settled: travel === Number(g.vault.open),
    };
  }
  function passageMarker(id: 'rail' | 'tunnel') {
    return screen(id === 'rail' ? fixed.rail : pt(fixed.tunnel.x, fixed.tunnel.y + 0.54), height[id]);
  }
  function passageHint(g: Game, id: 'rail' | 'tunnel', selected: boolean) {
    const marker = passageMarker(id),
      origin = g.player.route.at(-1) ?? g.player.pos;
    const exit = otherSide(id, origin);
    const c0 = g.cargo.carried ? amber : exit || selected ? mint : '#baf3ff';
    if (exit && (selected || !g.player.route.length)) {
      const end = screen(exit);
      output.c.setLineDash([3, 5]);
      // The rack marker is on the lintel. The actual crawl joins the two floor cells.
      line(id === 'tunnel' ? screen(origin) : marker, end, c0, 1.8);
      output.c.setLineDash([]);
      ring(end, 51 * camera.s, g.vision.sees(exit) ? red : c0, 2);
    }
    if (g.equipment.optic && camera.contains(marker))
      tags.set(
        id,
        label(pt(marker.x, marker.y - 24), id === 'rail' ? (g.cargo.carried ? 'Бросок' : 'Перила') : 'Лаз', c0, marker),
      );
  }

  return {
    passageMarker, clipTunnel, barrelScuffs, tunnelLights, sprite, gatePose, propDisplay, cartHints,
    passageHint,
  };
}
