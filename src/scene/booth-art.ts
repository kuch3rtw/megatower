import type { Cell } from '../game/engine';
import { interiorFrames, interiorSpritePlacement } from './interior-sprites';
import type { Footprint } from './room-grid';

export function boothPlacement(room: Cell, footprint: Footprint, mirrored: boolean) {
  const fit = interiorSpritePlacement(interiorFrames.booth, room, footprint, mirrored);
  return { ...fit, booth: {
    cushion: fit.projectPixel([217, 353]),
    tabletop: fit.projectPixel([252, 345])
  } };
}
