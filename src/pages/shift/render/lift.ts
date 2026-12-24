import { fixed, Game, pt } from '../../../entities/shift';
import { revealRen } from '../occlusion';
import type { SurfaceLayer } from './surface';
import type { PaintLayer } from './paint';
import type { AssetsLayer } from './assets';

export type LiftLayer = ReturnType<typeof createLiftLayer>;

export function createLiftLayer(surfaceLayer: SurfaceLayer, paintLayer: PaintLayer, assets: AssetsLayer) {
  const { camera, screen, output } = surfaceLayer;
  const { line, glow, dot } = paintLayer;
  const { dimmed, art } = assets;

  function hydraulics(g: Game) {
    const z = g.lift.platformHeight,
      s = camera.s;
    for (const p of [pt(6.33, 7.36), pt(7.36, 6.33)]) {
      // The two fixed cylinders in the shaft terminate at -2.09.
      const base = screen(p, -2.09),
        rod = screen(p, z - 0.39);
      if (rod.y >= base.y) continue;
      const steel = output.c.createLinearGradient(base.x - 25 * s, 0, base.x + 25 * s, 0);
      steel.addColorStop(0, '#081524');
      steel.addColorStop(0.24, '#1c4960');
      steel.addColorStop(0.38, output.standby ? '#235166' : '#6899ab');
      steel.addColorStop(0.57, '#1e3e53');
      steel.addColorStop(1, '#0b1725');
      output.c.fillStyle = steel;
      output.c.fillRect(base.x - 25 * s, rod.y, 50 * s, base.y - rod.y);
      line(pt(base.x - 25 * s, base.y), pt(base.x + 25 * s, base.y), '#0c1820', 6 * s);
    }
    for (const p of [pt(5.43, 8.29), pt(8.29, 5.43)]) {
      const lamp = screen(p, 0.5);
      const moving = g.lift.moving && Math.sin(g.lift.arrival * 19) > 0;
      glow(lamp, 83 * s, moving ? '#ff6027de' : '#ffc17b52');
      if (moving) dot(lamp, 10 * s, '#ffeabd');
      const shoe = screen(p, z - 0.08);
      glow(shoe, 92 * s, g.lift.moving ? '#7ceaffac' : '#79e5ff45');
    }
  }
  // Both passes share the same camera and pivot. The handrail always
  // passes in front of Ren, including when the lift is below the floor.
  function liftLayer(g: Game, layer: 'platform' | 'railing') {
    const pos = screen(fixed.lift, g.lift.platformHeight);
    const image = (output.standby ? dimmed : art)[layer];
    const w = image.width * camera.s,
      h = image.height * camera.s;
    output.c.save();
    if (layer === 'railing' && revealRen(g) && g.zone.warehouse && g.targets.near('lift'))
      output.c.globalAlpha = Math.min(1, 0.36 + (8 - Math.max(g.player.pos.x, g.player.pos.y)) * 0.56);
    output.c.drawImage(image, pos.x - w / 2, pos.y - h / 2, w, h);
    output.c.restore();
  }

  return { hydraulics, liftLayer };
}
