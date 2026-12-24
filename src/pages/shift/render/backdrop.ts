import { fixed, Game, pt } from '../../../entities/shift';
import { passingTrain } from '../transit';
import { roomWidth, roomHeight, centerU } from '../projection';
import type { SurfaceLayer } from './surface';
import type { PaintLayer } from './paint';
import type { AssetsLayer } from './assets';

export type BackdropLayer = ReturnType<typeof createBackdropLayer>;

export function createBackdropLayer(surfaceLayer: SurfaceLayer, paintLayer: PaintLayer, assets: AssetsLayer) {
  const { camera, backdrop, screen, city, ease, output } = surfaceLayer;
  const { glow, line } = paintLayer;
  const { roomArt } = assets;

  function paintBackdrop(g: Game, blackOut: number, moving: boolean) {
    const { w, h, s, x, y } = camera;
    const key = [s, x, y, g.equipment.optic, blackOut].join(',');
    if (!moving && key === output.backgroundKey) return;
    output.backgroundKey = moving ? '' : key;
    const c = backdrop.getContext('2d')!;
    c.imageSmoothingQuality = moving ? 'low' : 'high';
    c.clearRect(0, 0, w, h);
    const origin = pt(w / 2 + x - centerU * s, h / 2 + y - camera.pivotV * s);
    glow(pt(w / 2 + x, h / 2 + y + 416 * s), 835 * s, '#020a13e0', c);
    c.save();
    if (g.equipment.optic) c.filter = 'saturate(.6) hue-rotate(18deg)';
    if (blackOut < 1) c.drawImage(roomArt.room, origin.x, origin.y, roomWidth * s, roomHeight * s);
    c.restore();
    if (blackOut) {
      c.globalAlpha = blackOut;
      c.drawImage(roomArt.standby, origin.x, origin.y, roomWidth * s, roomHeight * s);
      for (const p of [fixed.light, fixed.door, fixed.lift]) glow(screen(p, 1), 200 * s, '#fe69452d', c);
    }
    c.globalAlpha = 1;
    c.save();
    c.globalCompositeOperation = 'screen';
    if (blackOut < 1) {
      c.globalAlpha = 1 - blackOut;
      for (const y of [2.91, 3.8, 4.67, 5.55]) glow(screen(pt(0.22, y), 3.12), 137 * s, '#ff632018', c);
      for (const x of [4, 5, 6]) glow(screen(pt(x, 0.32), 3.11), 143 * s, '#17d1ec26', c);
      if (!g.delivery) glow(screen(fixed.case, 1.2), 119 * s, '#ffc15626', c);
      glow(screen(pt(fixed.tunnel.x, fixed.tunnel.y + 0.49), 0.86), 75 * s, '#58e6fc27', c);
    }
    c.restore();
    // Bare metal along the old scrape, running to the previous drum seat.
    // Keep wear on the floor after the drum moves.
    for (const side of [-1, 1]) {
      for (const [a, b, d] of [
        [1.04, 1.31, 0.32],
        [1.35, 1.52, 0.32],
        [1.17, 1.52, 0.38],
      ]) {
        const y = fixed.service.y + side * d;
        line(screen(pt(a, y), 0.02), screen(pt(b, y), 0.02), '#15202ec4', 6 * s, c);
        line(
          screen(pt(a, y), 0.038),
          screen(pt(b, y), 0.038),
          blackOut > 0.5 ? '#7a8b99a0' : '#ffe4b9cf',
          3 * s,
          c,
        );
      }
    }
  }

  function drawSky(clock: number, dxRoom: number, dyRoom: number) {
    const { w, h, x, y } = camera;
    output.c.save();
    output.c.clearRect(0, 0, w, h);
    output.c.globalAlpha = 0.8;
    // Distant towers move more slowly than the warehouse.
    const bleed = (camera.zoom - 1) * 0.045;
    const dx = x - dxRoom - (camera.frame.x + camera.frame.width / 2 - w / 2);
    const dy = y - dyRoom - (camera.frame.y + camera.frame.height / 2 - h / 2);
    output.c.translate(-w * bleed + dx * 0.06, -h * bleed + dy * 0.06);
    output.c.scale(1 + 2 * bleed, 1 + 2 * bleed);
    output.c.drawImage(city, 0, 0, w, h);
    passingTrain(output.c, w, h, clock);
    output.c.globalAlpha = 1;
    output.c.restore();
    output.c.beginPath();
    output.c.strokeStyle = '#8ccbf329';
    output.c.lineWidth = 0.85;
    for (let i = 0; i < 110; i++) {
      const a = ((i * 0.61803398875) % 1) * w,
        b = (clock * (0.15 + (i % 3) * 0.033) + i * 431.37 + i * i * 19.7) % h;
      output.c.moveTo(a, b);
      output.c.lineTo(a - 1.7, b + 9);
    }
    output.c.stroke();
  }

  // Fade whole floors in the same order at a doorway or a vertical connection.
  const frontOpacity = (blend: number) => ease((1 - blend) * 2);
  const rearOpacity = (blend: number) => ease(blend * 3);

  return { rearOpacity, drawSky, frontOpacity, paintBackdrop };
}
