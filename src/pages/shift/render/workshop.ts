import { makeWorkshop } from '../workshop';
import type { SurfaceLayer } from './surface';
import type { PaintLayer } from './paint';

export type WorkshopLayer = ReturnType<typeof createWorkshopLayer>;

export function createWorkshopLayer(surfaceLayer: SurfaceLayer, paintLayer: PaintLayer) {
  const { camera, screen, ease, output } = surfaceLayer;
  const { line, dot, glow, ring } = paintLayer;

  const { motion, extractor, breakerGrip, breakerDisplay, hitsHologram, activeEdges, mechanisms, airAndPower, lockerPoint, latch, cartTracks, handleCase, dispatch } =
    makeWorkshop(() => output.c, camera, screen, line, dot, glow, ring, ease);

  return {
    hitsHologram, motion, activeEdges, handleCase, lockerPoint, breakerGrip, extractor, dispatch,
    airAndPower, mechanisms, breakerDisplay, cartTracks, latch,
  };
}
