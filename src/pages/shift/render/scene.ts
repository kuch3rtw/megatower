import { paintInterception } from './interception';
import { paintGuidance } from './guidance';
import { createAccessPainter } from './access';
import { createIntentPainter } from './intent';
import { createSceneSignals } from '../scene-signals';
import { type ResponseTarget, fixed, liftDrop, machines, cardMount, Game } from '../../../entities/shift';
import { roomFrames, shaftFrame } from '../framing';
import type { SurfaceLayer } from './surface';
import type { WorkshopLayer } from './workshop';
import type { LevelsLayer } from './levels';
import type { BackdropLayer } from './backdrop';
import type { WarehouseLayer } from './warehouse';
import type { DoorsLayer } from './doors';
import type { BayLayer } from './bay';
import type { RoutesLayer } from './routes';
import type { GeometryLayer } from './geometry';
import type { ActorsLayer } from './actors';
import type { PaintLayer } from './paint';

import type { FrameOptions } from './frame-options';

type Inputs = {
  surfaceLayer: SurfaceLayer;
  workshopLayer: WorkshopLayer;
  levelsLayer: LevelsLayer;
  backdropLayer: BackdropLayer;
  warehouseLayer: WarehouseLayer;
  doorsLayer: DoorsLayer;
  bayLayer: BayLayer;
  routesLayer: RoutesLayer;
  geometryLayer: GeometryLayer;
  actorsLayer: ActorsLayer;
  paintLayer: PaintLayer;
};

export function createSceneLayer(inputs: Inputs) {
  const { camera, receivingOffset, ease, backdrop, screen, between, mint, red, amber, output } = inputs.surfaceLayer;
  const { motion } = inputs.workshopLayer;
  const { drawLevels } = inputs.levelsLayer;
  const { frontOpacity, drawSky } = inputs.backdropLayer;
  const { drawWarehouse } = inputs.warehouseLayer;
  const { cutDoorWall, drawReceivingDoor } = inputs.doorsLayer;
  const { drawBay } = inputs.bayLayer;
  const { drawRoute } = inputs.routesLayer;
  const { doorSill, reader, receivingReader, markerHeight } = inputs.geometryLayer;
  const { actor } = inputs.actorsLayer;
  const { line, dot, ring, label } = inputs.paintLayer;

  const paintAccess = createAccessPainter(inputs.surfaceLayer, inputs.geometryLayer, inputs.paintLayer);
  const paintIntent = createIntentPainter(inputs.surfaceLayer, inputs.geometryLayer, inputs.paintLayer);

  function draw(g: Game, clock: number, options: FrameOptions) {
    drawRoom(g, clock, options);
    // Resolve against this frame's projected controls, after camera motion and occlusion.
    const intent = options.preview?.();
    if (intent) paintIntent(g, intent, !!options.arc);
    const forecast = intent?.guard?.forecast;
    if (forecast && !intent.walkOnly)
      paintInterception(inputs.surfaceLayer, inputs.paintLayer, g, forecast, !!intent.guard?.meeting);
    else if (!options.arc && g.theft.intercepting)
      paintInterception(inputs.surfaceLayer, inputs.paintLayer, g, g.theft.intercepting, true);
    paintGuidance(inputs.surfaceLayer, inputs.paintLayer, g, clock, options);
    paintAccess(g, clock, options);
  }

  function drawRoom(g: Game, clock: number, options: FrameOptions) {
    const { selected, aim = '', hint, showAdvice = true, feedback = true } = options;
    output.standby = !g.props.power;
    motion.update(g, selected, hint, clock);
    // Project the same world seam in both local cameras. Slide along that displacement
    // while Ren takes the single step between the two adjacent floor cells.
    const travel = 1 - g.door10.blend;
    if (g.ventilation.inside || g.ventilation.changingFloor) return drawLevels(g,clock);
    const bayWeight = g.door10.inside ? 1 - travel : travel;
    const lower = Math.max(0, -g.lift.platformHeight / liftDrop);
    if (bayWeight) camera.focus(roomFrames.hall, roomFrames.bay, bayWeight, receivingOffset);
    else camera.focus(roomFrames.hall, shaftFrame, lower);
    const sign = g.door10.inside ? 1 : -1;
    const dxRoom = sign * receivingOffset.x * camera.s;
    const dyRoom = sign * receivingOffset.y * camera.s;
    const hallOpacity = frontOpacity(bayWeight);
    const cut = ease((bayWeight - .15) / .32);
    // The static background cache is invalid while the camera moves. Render
    // the live warehouse straight into that buffer and composite it once.
    camera.followDoor(0, 0);
    if (travel) {
      const display = output.c;
      output.c = backdrop.getContext('2d')!;
      output.c.save();
      try {
        drawWarehouse(g, clock, options);
        cutDoorWall(cut);
      } finally {
        output.c.restore();
        output.c = display;
      }
    }
    if (g.door10.inside) camera.followDoor(dxRoom, dyRoom);
    drawSky(clock, g.door10.inside ? dxRoom : 0, g.door10.inside ? dyRoom : 0);
    if (g.door10.inside || travel) {
      output.c.save();
      drawBay(g, clock, aim, travel, bayWeight, g.door10.inside ? 0 : dxRoom, g.door10.inside ? 0 : dyRoom);
      if (travel) {
        output.c.resetTransform();
        output.c.globalAlpha = hallOpacity;
        output.c.drawImage(backdrop, 0, 0);
      }
      output.c.restore();
      if (g.door10.inside && travel) drawRoute(g);
      const behindDoor = g.door10.doorwayPosition.y < doorSill(g).y;
      if (!behindDoor) drawReceivingDoor(g);
      if (travel) actor(g, undefined, clock, 0, hallOpacity * (1 - cut));
      if (behindDoor) drawReceivingDoor(g);
      if (!travel) sceneSignals(g, showAdvice, feedback, options.arc);
      return;
    }
    drawWarehouse(g, clock, options);
    if (!travel) sceneSignals(g, showAdvice, feedback, options.arc);
  }

  function responseAnchor(g: Game, target: ResponseTarget) {
    if (target === '09') return reader();
    if (target === '10') return receivingReader(g);
    if (target === 'ren') return screen(g.player.pos, g.player.quiet ? 1.05 : 1.7);
    if (target === 'barrel') {
      const moved = ease((g.time - g.props.barrelMovedAt - .075) / .52);
      return screen(between(fixed.service, g.props.barrel, moved), 1.12);
    }
    if (target === 'cabinet') return screen(cardMount.p, cardMount.height);
    if (target === 'relay' || target === 'cache' || target === 'purge' || target === 'belt') {
      const m = machines[target];
      return screen(m.panel, m.height);
    }
    return screen(g.targets.at(target), markerHeight(g, target));
  }

  // Render world-space feedback once on the display after composing the rooms.
  const sceneSignals = createSceneSignals({
    c: output.c, camera, mint, red, amber, screen, responseAnchor, line, dot, ring, label, between, ease,
  });

  return { draw };
}
