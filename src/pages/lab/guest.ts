import { points, type Item, type Room } from './layout';
import pose from '../../../art/ren-guest/eat_90.json';

// The preview guest has one authored chair/table pairing, facing +X.
export function guestPlace(items: Item[], room: Room) {
  const table = items.find(item => item.kind === 'table');
  if (!table) return;
  const seat = items.find(item => item.kind === 'chair' && item.angle === pose.rotationDegreesCCW &&
    item.x === table.x - 1 && item.y === table.y + 1);
  if (!seat || !points(items, items.indexOf(table), table, room)
    .some(p => p.x === seat.x && p.y === seat.y && !p.blocked)) return;
  const x = seat.x + .59, y = seat.y + .5;
  const [dx,dy,z] = pose.bowlOffset;
  return { table, seat, x, y, bowl: { x: x + dx, y: y + dy, z } };
}

export type GuestState = 'waiting' | 'served' | 'eating' | 'finished';

// Visual time only. The chef can start the next order during this meal.
export class Guest {
  private elapsed = Infinity;

  serve() {
    this.elapsed = 0;
  }

  tick(seconds: number) {
    this.elapsed += seconds;
  }

  get state(): GuestState {
    if (this.elapsed >= 7) return 'waiting';
    if (this.elapsed >= 5.4) return 'finished';
    return this.elapsed % 1.8 < .65 ? 'served' : 'eating';
  }
}
