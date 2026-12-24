import { duct, relayDepth, relay, ductPosition, Game, pt } from '../../../entities/shift';
import { drawVentilation, ventBounds } from '../ventilation';
import { roomFrames } from '../framing';
import { project } from '../projection';
import type { SurfaceLayer } from './surface';
import type { BackdropLayer } from './backdrop';
import type { WorkshopLayer } from './workshop';
import type { AssetsLayer } from './assets';
import type { BayLayer } from './bay';
import type { DoorsLayer } from './doors';
import type { WarehouseLayer } from './warehouse';

export type LevelsLayer = ReturnType<typeof createLevelsLayer>;

type Inputs = {
  surfaceLayer: SurfaceLayer;
  backdropLayer: BackdropLayer;
  workshopLayer: WorkshopLayer;
  assets: AssetsLayer;
  bayLayer: BayLayer;
  doorsLayer: DoorsLayer;
  warehouseLayer: WarehouseLayer;
};

export function createLevelsLayer(inputs: Inputs) {
  const { assets } = inputs;
  const { receivingOffset, ease, camera, world, full, backdrop, screen, output } = inputs.surfaceLayer;
  const { drawSky, rearOpacity } = inputs.backdropLayer;
  const { motion } = inputs.workshopLayer;
  const { roomArt } = assets;
  const { drawBay } = inputs.bayLayer;
  const { drawReceivingDoor } = inputs.doorsLayer;
  const { drawWarehouse } = inputs.warehouseLayer;

  const bayToHall = pt(-receivingOffset.x, -receivingOffset.y);

  // Align both levels at the active hatch in warehouse coordinates. Render
  // each storey as a single layer, with the enclosed riser between them.
  function drawLevels(g: Game, clock: number) {
    const bay = g.passages.transit?.id === 'duct';
    const t = ease(g.ventilation.descent);
    const upper = bay ? roomFrames.bay : roomFrames.hall;
    camera.focus(upper, ventBounds, t, bay ? bayToHall : undefined);
    const { w, h, s } = camera;
    const dx = bay ? bayToHall.x * s : 0, dy = bay ? bayToHall.y * s : 0;
    camera.followDoor(dx,dy);
    // The lower deck is already in warehouse coordinates. The sky tracks
    // that same world camera, including the final frame at the bay hatch.
    drawSky(clock,0,0);
    const anchor = bay ? relay.duct : relay.exit;
    const drawBelow = () => drawVentilation(output.c,camera,g,motion.rotor,roomArt.ventilation,() => {
      // During the handoff the game changes local rooms halfway down.
      // Keep the projection on the same rung on either side of that tick.
      const p = g.ventilation.changingFloor ? anchor : ductPosition(g.player.pos);
      // The upper plate still hides the ladder here. Bring in the lower
      // figure before fading that plate so the torso stays attached.
      if (g.ventilation.changingFloor) output.c.globalAlpha *= ease((t-.26)/.13);
      const floor = world(p);
      output.c.translate(-floor.u,-floor.v);
      assets.actors(output.c,g,undefined,full(p,relayDepth+g.ventilation.ladderHeight),
        g.player.facing,output.standby,clock/1000,0,1,true);
    });
    if (!g.ventilation.changingFloor) return drawBelow();

    output.backgroundKey = '';
    const display = output.c;
    const layer = (alpha: number, paint: () => void) => {
      if (alpha <= 0) return;
      output.c = backdrop.getContext('2d')!;
      output.c.save();
      try {
        output.c.clearRect(0,0,w,h);
        paint();
      } finally {
        output.c.restore();
        output.c = display;
        camera.followDoor(dx,dy);
      }
      output.c.save();
      output.c.resetTransform();
      output.c.globalAlpha = alpha;
      output.c.drawImage(backdrop,0,0);
      output.c.restore();
    };
    if (rearOpacity(t) < 1) layer(rearOpacity(t), drawBelow);
    else drawBelow();

    // Fade the upper floor into shadow before revealing the duct below.
    layer(1-ease((t-.345)/.25), () => {
      camera.followDoor(0,0);
      if (bay) {
        drawBay(g,clock,'',0,1,0,0);
        drawReceivingDoor(g);
      } else drawWarehouse(g,clock);
      output.c.save();
      output.c.globalCompositeOperation = 'source-atop';
      output.c.globalAlpha = .93*ease((t-.25)/.21);
      output.c.fillStyle = '#03101e';
      output.c.fillRect(0,0,w,h);
      output.c.restore();
      if (g.ventilation.ladderHeight < -2.95) return;
      const top = bay ? duct.bay : anchor;
      const foot = screen(top,g.ventilation.ladderHeight);
      const p = full(top,g.ventilation.ladderHeight), a = project(p);
      output.c.save();
      // Only the part of the upper figure above the near rim is visible.
      const lip = screen(top,.047);
      const halfWidth = .92 * 96 * s;
      output.c.beginPath();
      output.c.moveTo(lip.x-halfWidth,lip.y-330*s);
      output.c.lineTo(lip.x+halfWidth,lip.y-330*s);
      output.c.lineTo(lip.x+halfWidth,lip.y);
      output.c.lineTo(lip.x,lip.y+halfWidth/2);
      output.c.lineTo(lip.x-halfWidth,lip.y);
      output.c.clip();
      output.c.translate(foot.x,foot.y);
      output.c.scale(s,s);
      output.c.translate(-a.u,-a.v);
      // At 10 the depth pass also contains the stack in front of the hatch.
      // At 09 the lip alone replaces the solid floor over the open shaft.
      assets.actors(output.c,g,undefined,p,g.player.facing,output.standby,clock/1000,0,bay ? 1 : 0,false);
      output.c.restore();
    });
  }

  return { drawLevels };
}
