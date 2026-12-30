import { createSightOverlay } from '../../../shared/ren/sight-cells';
import { floorMaskFromDepth } from '../../../shared/ren/depth';
import { Game, pt } from '../../../entities/shift';
import { visibleCells } from '../sight';
import { roomWidth, roomHeight, centerU } from '../projection';
import type { SurfaceLayer } from './surface';

export type ConesLayer = ReturnType<typeof createConesLayer>;

export function createConesLayer(surfaceLayer: SurfaceLayer) {
  const { world, camera, output } = surfaceLayer;

  // Keep the cell overlay on the floor, off the tops of the crates and the gate.
  const floorMask = document.createElement('canvas'), bayFloorMask = document.createElement('canvas');
  const warehouse = createSightOverlay(floorMask,world);
  const receiving = createSightOverlay(bayFloorMask,world);
  function prepareFloor(target: HTMLCanvasElement, mask: Uint8ClampedArray, lift: boolean) {
    const ctx = floorMaskFromDepth(target,mask,roomWidth,roomHeight,world(pt(0,0)));
    if (!lift) return;
    // The mobile deck is absent from the static depth pass.
    ctx.beginPath();
    for (const p of [pt(5.5, 5.5), pt(5.5, 8.5), pt(8.5, 8.5), pt(8.5, 5.5)]) {
      const { u, v } = world(p);
      ctx.lineTo(u / 2, v / 2);
    }
    ctx.fill();
  }
  function drawSectors(g: Game, bay: boolean) {
    if (g.lift.departing) return;
    const canvas = (bay ? receiving : warehouse)(visibleCells(g,bay));
    if (!canvas) return;
    const { w, h, x, y, s } = camera;
    output.c.drawImage(canvas, w / 2 + x - centerU * s, h / 2 + y - camera.pivotV * s, roomWidth * s, roomHeight * s);
  }

  return { prepareFloor, floorMask, bayFloorMask, drawSectors };
}
