import type { Cell, Footprint } from '../../../../entities/tower';
import { interiorFrames, interiorSpritePlacement } from './interior-sprites';

export function boothPlacement(room: Cell, footprint: Footprint, mirrored: boolean) {
  const fit = interiorSpritePlacement(interiorFrames.booth, room, footprint, mirrored);
  return { ...fit, booth: {
    cushion: fit.projectPixel([217, 353]),
    tabletop: fit.projectPixel([252, 345]),
    nearCushion: fit.projectPixel([322, 437]),
    nearTabletop: fit.projectPixel([298, 362])
  } };
}
