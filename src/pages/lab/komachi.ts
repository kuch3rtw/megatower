import { Visit } from './guest';
import { entrance, type Item } from './layout';
import plan from './komachi.json';

export const { kitchen, room, passage, diningStart, cookStart } = plan;
export const street = entrance(room);
export const stations = plan.stations as Item[];
export const furniture = plan.furniture as Item[];

// Leave space for walk-ins. Only one guest uses the shared aisle at a time.
export class Diners {
  readonly visits: Visit[];
  private next = 0;

  constructor(service: string | null = null) {
    const seats = service === 'morning' || service === 'lunch' || service === 'night'
      ? plan.seating[service] : plan.seating.evening;
    this.visits = seats.map(i => new Visit(furniture,room,i));
    for (const [i,guest] of this.visits.entries()) {
      guest.tick(30);
      guest.serve();
      guest.tick(i*.87);
    }
  }

  tick(dt: number) {
    const walking = this.visits.find(g => g.active);
    for (const [i,guest] of this.visits.entries()) {
      guest.tick(dt, !!walking || i !== this.next);
      if (guest.hasOrder) guest.serve();
    }
    if (walking?.seated) this.next = (this.next+1)%this.visits.length;
  }

  get door() { return Math.max(...this.visits.map(g => g.door)); }

  get sightlines(): {x:number;y:number}[] {
    const points = this.visits.flatMap(v => v.seated ? [{x:v.seated.x,y:v.seated.y}] : []);
    const walker = this.walker;
    if (walker && walker.alpha>0) points.push(walker);
    return points;
  }

  get walker() {
    const frame = this.visits.find(g => g.active)?.frame;
    if (frame) frame.alpha *= Math.max(0, Math.min(1, (room.rows - frame.y) * 2));
    return frame;
  }
}
