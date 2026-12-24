import { bay as receivingLayout, fixtures, duct, receivingLandings, receivingRail, dist, Game, type Point } from '../../../entities/shift';
import { depthQueue, roomReveal } from '../occlusion';
import { roomWidth, roomHeight, centerU } from '../projection';
import type { SurfaceLayer } from './surface';
import type { ConesLayer } from './cones';
import type { RoutesLayer } from './routes';
import type { HatchLayer } from './hatch';
import type { EquipmentLayer } from './equipment';
import type { AssetsLayer } from './assets';
import type { WorkshopLayer } from './workshop';
import type { PaintLayer } from './paint';
import type { FixturesLayer } from './fixtures';
import type { GeometryLayer } from './geometry';
import type { BackdropLayer } from './backdrop';
import type { ActorsLayer } from './actors';
import type { DoorsLayer } from './doors';

export type BayLayer = ReturnType<typeof createBayLayer>;

type Inputs = {
  surfaceLayer: SurfaceLayer;
  conesLayer: ConesLayer;
  routesLayer: RoutesLayer;
  hatchLayer: HatchLayer;
  equipmentLayer: EquipmentLayer;
  assets: AssetsLayer;
  workshopLayer: WorkshopLayer;
  paintLayer: PaintLayer;
  fixturesLayer: FixturesLayer;
  geometryLayer: GeometryLayer;
  backdropLayer: BackdropLayer;
  actorsLayer: ActorsLayer;
  doorsLayer: DoorsLayer;
};

export function createBayLayer(inputs: Inputs) {
  const { assets } = inputs;
  const { camera, screen, ease, between, mint, output } = inputs.surfaceLayer;
  const { drawSectors } = inputs.conesLayer;
  const { drawNoise, drawRoute } = inputs.routesLayer;
  const { makeFloorGrille, grilleHint } = inputs.hatchLayer;
  const { bayEquipment } = inputs.equipmentLayer;
  const { props, dimmed, roomArt } = assets;
  const { handleCase, motion } = inputs.workshopLayer;
  const { glow, ring } = inputs.paintLayer;
  const { caseEdges, gripEdges, fixture } = inputs.fixturesLayer;
  const { strips } = inputs.geometryLayer;
  const { rearOpacity } = inputs.backdropLayer;
  const { queueActors } = inputs.actorsLayer;
  const { drawCurb } = inputs.doorsLayer;

  let floorGrille: HTMLCanvasElement | undefined, openGrille: HTMLCanvasElement | undefined;
  function drawReceivingItems(g: Game, aim: string) {
    const s = camera.s;
    drawSectors(g, true);
    drawNoise(g, true);
    if (g.ventilation.ductKnown) {
      const p = screen(duct.bay);
      const open = g.ventilation.changingFloor && g.passages.transit?.id === 'duct' ? ease(g.ventilation.descent/.1) : 0;
      output.c.save();
      output.c.translate(p.x,p.y);
      output.c.scale(s,s);
      if (open) output.c.drawImage(openGrille ??= makeFloorGrille(true),-100,-50);
      if (open < 1) {
        // Clip the moving portion after depth masking it against the crates.
        if (open) {
          output.c.transform(1,.5,-1,.5,0,0);
          output.c.beginPath();
          output.c.rect(-50,-50,100*(1-open),100);
          output.c.clip();
          output.c.transform(.5,-.5,1,1,0,0);
        }
        output.c.drawImage(floorGrille ??= makeFloorGrille(false),-100,-50);
      }
      output.c.restore();
    }
    if (g.ventilation.ductKnown && !g.cargo.carried && !g.ventilation.changingFloor)
      grilleHint('duct', duct.bay);
    if (g.watch) bayEquipment(g);
    const box = g.cargo.parcel;
    const effect = g.door10.inside ? g.events.effect : undefined;
    const age = effect ? g.time - effect.t : Infinity;
    function parcel(p: Point, z: number) {
      props.get('case')!.draw(p, z, 0.69, true);
      handleCase(p, z, .69, motion.cue('case'));
    }
    if (g.cargo.inReceiving && box.kind === 'floor') {
      const foot = screen(box.p);
      const light = fixtures.case.light(g, motion.cue('case'), aim === 'magnet' && g.equipment.magnetic('case') ? 'case' : g.player.focus);
      if (light) {
        output.c.save();
        output.c.globalAlpha *= light.alpha;
        glow(foot, 112 * s, light.tint + '95');
        ring(foot, 61 * s, light.tint);
        output.c.restore();
      }
      const drop = effect?.kind === 'drop' ? 0.49 * (1 - ease(age / 0.4)) : 0;
      parcel(box.p, drop);
      if (!drop && g.cargo.canPickUp) caseEdges(box.p, 0, .69);
    } else if (g.cargo.inReceiving && box.kind === 'flight') {
      const f = ease((g.time - box.start - 0.18) / (box.lands - box.start - 0.18));
      const p = between(box.from, box.to, f);
      ring(screen(p), 38 * s, '#0007', 3);
      parcel(p, 0.82 * (1 - f) + 1.55 * Math.sin(f * Math.PI));
    } else if (g.cargo.carried && effect?.item === 'case') {
      const magnet = effect.kind === 'magnet';
      const f = magnet ? ease(age / 0.46) : ease((age - 0.08) / 0.41);
      if (f < 1) parcel(between(effect.q, g.player.pos, f), 0.52 * f);
    }
    if (!g.door10.inside) return;
    if (aim === 'blink') {
      for (const q of receivingLayout.tiles) if (g.equipment.canBlink(q)) ring(screen(q), 43 * s, mint);
    }
    strips.length = 0;
    if (!g.passages.transit) gripEdges('rail', screen(receivingRail, .99), .5, 24, 10);
    fixture(g, 'rail', g.player.focus, undefined, aim);
    if (g.equipment.optic || g.player.focus === 'rail') {
      for (const q of receivingLandings) ring(screen(q), 40 * s, mint);
    }
  }

  function drawBay(g: Game, clock: number, aim: string, travel: number, bayWeight: number, dxRoom: number, dyRoom: number) {
    const {w,h,s,x,y} = camera;
    output.c.globalAlpha = rearOpacity(bayWeight);
    output.c.imageSmoothingQuality = travel ? 'low' : 'high';
    output.c.drawImage(
      output.standby ? dimmed.receivingWatch : roomArt.receivingWatch,
      w / 2 + x - centerU * s - dxRoom,
      h / 2 + y - camera.pivotV * s - dyRoom,
      roomWidth * s,
      roomHeight * s,
    );
    output.c.save();
    output.c.translate(-dxRoom, -dyRoom);
    if (g.delivery || g.watch) drawReceivingItems(g, aim);
    if (g.door10.inside && !travel) drawRoute(g);
    const queue = depthQueue();
    // Keep the stack in front throughout the climb and the first step
    // out of the recess. Low props elsewhere should also occlude the feet.
    const reveal = g.watch && g.door10.inside && !g.ventilation.changingFloor
      ? .87 * roomReveal(g, assets.bayDepth) * ease(dist(g.player.pos, duct.bay)) : 0;
    queueActors(queue, g, true, clock, reveal);
    queue.paint();
    output.c.restore();
    // The lip belongs to the far floor, behind the doorway and Ren.
    drawCurb('receiving', g, rearOpacity(bayWeight) * (output.standby ? .6 : 1));
  }

  return { drawBay };
}
