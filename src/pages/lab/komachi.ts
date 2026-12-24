import { Visit } from './guest';
import { entrance, type Item } from './layout';
import plan from './komachi.json';

export const { room, passage, cookStart } = plan;
export const street = entrance(room);
export const furniture = plan.furniture as Item[];

// Keep two seats free. Only one guest uses the shared aisle at a time.
export class Diners {
  readonly visits = [0,1,3,4,6,7].map(i => new Visit(furniture,room,i));
  private next = 0;

  constructor() {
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

  get key() {
    return this.visits.map(g => g.portrait + '/' + g.state).join('|');
  }

  get walker() {
    const frame = this.visits.find(g => g.active)?.frame;
    if (frame) frame.alpha *= Math.max(0, Math.min(1, (room.rows - frame.y) * 2));
    return frame;
  }
}
