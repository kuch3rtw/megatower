import hall from '../../../art/shift/room.bounds.json';
import bay from '../../../art/shift/receivingWatch.bounds.json';
import platform from '../../../art/shift/platform.bounds.json';
import { rooms } from './architecture.json';
import type { Bounds } from './camera';
import { fixed } from './game';
import { project } from './projection';
import type { Room } from './rooms';

// The artist's room render and the separately drawn platform have different
// pivots. Clip the empty shaft at the lower edge of the raised platform.
const deck = project({ ...fixed.lift, z: 0 });
export const shaftFrame = { ...hall, ...rooms.hall.framing };
export const roomFrames = {
  hall: { ...shaftFrame, bottom: Math.min(hall.bottom, deck.v + platform.bottom) },
  bay,
} satisfies Record<Room, Bounds>;
