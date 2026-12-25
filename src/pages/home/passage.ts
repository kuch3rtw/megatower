import type { Cell } from '../lab/path';
import { ductTime, ductTrip, hatch } from './duct';
import { rooms, type Exit } from './route';
import { crossing, duration, ease, type Crossing } from './transit';

const slideDuration = .65;
type Trip = Crossing & { duct?: boolean };
type Entry = { index: number; start: Cell; revealed: boolean };

// A passage owns its clock. Renderers only read the crossing and planter pose.
export class RoomPassage {
  readonly trip?: Readonly<Trip>;
  private readonly clock: { elapsed: number };
  private constructor(
    private readonly arrival: Entry,
    readonly angle: number,
    private readonly seconds: number,
    trip?: Trip,
  ) {
    this.trip = trip;
    this.clock = trip ?? { elapsed: 0 };
  }

  static begin(index: number, exit: Exit, pos: Cell, revealed: boolean) {
    if (exit.movePlant) {
      const door = hatch(index)!;
      return new RoomPassage({ index, start: pos, revealed: !revealed },
        Math.atan2(door.x - pos.x, door.y - pos.y), slideDuration);
    }
    // The lift has its own boarding and loading lifecycle.
    if (exit.to >= rooms.length) return;
    const trip = exit.duct ? ductTrip(index) : crossing(index, exit.to);
    const start = exit.duct ? hatch(trip.to)! : rooms[trip.to].exits.find(e => e.to === index)!;
    return new RoomPassage({ index: trip.to, start, revealed: !!exit.duct },
      Math.atan2(trip.end.x - trip.start.x, trip.end.y - trip.start.y),
      exit.duct ? ductTime : duration, trip);
  }

  get planter() {
    if (this.trip) return;
    const t = ease(this.clock.elapsed / slideDuration);
    return this.arrival.revealed ? t : 1 - t;
  }

  advance(dt: number) {
    if (this.clock.elapsed >= this.seconds) return;
    this.clock.elapsed = Math.min(this.seconds, this.clock.elapsed + dt);
    if (this.clock.elapsed === this.seconds) return this.arrival;
  }
}
