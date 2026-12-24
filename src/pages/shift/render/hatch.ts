import { fixed, duct, Game, pt, type Point } from '../../../entities/shift';
import { edgePulse } from '../workshop';
import type { WorkshopLayer } from './workshop';
import type { SurfaceLayer } from './surface';
import type { AssetsLayer } from './assets';
import type { ConesLayer } from './cones';

export type HatchLayer = ReturnType<typeof createHatchLayer>;

type Inputs = {
  workshopLayer: WorkshopLayer;
  surfaceLayer: SurfaceLayer;
  assets: AssetsLayer;
  conesLayer: ConesLayer;
};

export function createHatchLayer(inputs: Inputs) {
  const { motion } = inputs.workshopLayer;
  const { mint, world, screen, camera, ease, output } = inputs.surfaceLayer;
  const { art } = inputs.assets;
  const { bayFloorMask } = inputs.conesLayer;

  // The brackets follow the entire lid. Occluders affect only the final pixels.
  const grilleEdges = document.createElement('canvas');
  grilleEdges.width = 200;
  grilleEdges.height = 100;
  function grilleHint(id: 'service' | 'duct', pos: Point, alpha = 1) {
    const layer = grilleEdges.getContext('2d')!;
    layer.clearRect(0, 0, 200, 100);
    layer.save();
    layer.transform(1, .5, -1, .5, 100, 50);
    edgePulse(layer, motion.displayTime, 44, 44, mint, motion.cue(id), 'corners');
    layer.restore();
    if (id === 'duct') maskBayGrille(layer);
    else {
      // The curb is drawn dimmer at night. Its silhouette still fully occludes the lid.
      const curb = art.receivingHallCurb;
      const pivot = world(pt(3.5, 3.5)), center = world(pos);
      layer.save();
      layer.globalCompositeOperation = 'destination-out';
      layer.drawImage(curb, 100 + pivot.u - center.u - curb.width / 2, 50 + pivot.v - center.v - curb.height / 2);
      layer.restore();
    }
    const p = screen(pos);
    const s = camera.s;
    output.c.save();
    output.c.globalAlpha *= alpha;
    output.c.drawImage(grilleEdges, p.x - 100*s, p.y - 50*s, 200*s, 100*s);
    output.c.restore();
  }

  // Retract the grate before Ren puts a foot on the first rung.
  function hatch(g: Game) {
    const size = camera.s*96;
    const p = screen(fixed.service,.047);
    output.c.save();
    output.c.transform(size,size*.5,-size,size*.5,p.x,p.y);
    output.c.fillStyle = '#06101b';
    output.c.fillRect(-.46,-.46,.92,.92);
    output.c.strokeStyle = '#7496a3';
    output.c.lineWidth = .049;
    output.c.strokeRect(-.46,-.46,.92,.92);
    output.c.beginPath();
    output.c.rect(-.44,-.44,.88,.88);
    output.c.clip();
    output.c.translate(-.94*ease(g.ventilation.descent/.1),0);
    for (let i=0;i<8;i++) {
      output.c.fillStyle = '#78919c';
      output.c.fillRect(-.44,-.42+i*.11,.88,.046);
    }
    output.c.fillStyle = '#3a5261';
    output.c.fillRect(-.036,-.44,.072,.88);
    output.c.fillRect(.364,-.44,.076,.88);
    output.c.fillStyle = '#ed9f44';
    output.c.fillRect(.367,-.196,.069,.392);
    output.c.restore();
  }
  function grille(ctx: CanvasRenderingContext2D, open: boolean) {
    function plate(x: number, y: number, w: number, h: number, color: string) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    }
    plate(-66, -65, 132, 137, '#071526');
    plate(-63, -63, 126, 126, '#395565');
    plate(-63, -63, 126, 4, '#93b5bc');
    plate(-54, -54, 108, 108, '#06121a');
    if (open) return;
    for (let y = -50; y < 50; y += 14) {
      plate(-50, y, 100, 8, '#193549');
      plate(-50, y, 100, 3, '#618298');
    }
    for (const x of [-60, 55]) for (const y of [-59, 54]) plate(x, y, 5, 5, '#0c2032');
    plate(-26, 49, 52, 16, '#102232');
    plate(-23, 50, 46, 9, '#e07834');
    plate(-23, 50, 46, 3, '#ffcb72');
  }
  // Bake the floor grille once through the same depth mask as the sight cones.
  function makeFloorGrille(open: boolean) {
    const tile = document.createElement('canvas');
    tile.width = 200;
    tile.height = 100;
    const layer = tile.getContext('2d')!;
    layer.setTransform(.69, .345, -.69, .345, 100, 50);
    grille(layer,open);
    layer.resetTransform();
    maskBayGrille(layer);
    return tile;
  }
  function maskBayGrille(layer: CanvasRenderingContext2D) {
    const { u, v } = world(duct.bay);
    layer.save();
    layer.globalCompositeOperation = 'destination-in';
    layer.drawImage(bayFloorMask, (u - 100) / 2, (v - 50) / 2, 100, 50, 0, 0, 200, 100);
    layer.restore();
  }

  return { makeFloorGrille, grilleHint, hatch };
}
