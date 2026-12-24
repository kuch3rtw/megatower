import {
  architecture, fixed, type Room,
} from '../../entities/shift';
import hall from '../../../art/shift/room.bounds.json';
import bay from '../../../art/shift/receivingWatch.bounds.json';
import platform from '../../../art/shift/platform.bounds.json';
const { rooms } = architecture;
import type { Bounds } from './camera';
import { project } from './projection';

// The artist's room render and the separately drawn platform have different
// pivots. Clip the empty shaft at the lower edge of the raised platform.
const deck = project({ ...fixed.lift, z: 0 });
export const shaftFrame = { ...hall, ...rooms.hall.framing };
export const roomFrames = {
  hall: { ...shaftFrame, bottom: Math.min(hall.bottom, deck.v + platform.bottom) },
  bay,
} satisfies Record<Room, Bounds>;
