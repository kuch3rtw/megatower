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
  readonly customer?: Visit;
  private readonly regulars: Visit[];

  constructor(service: string | null = null, reserved?: number) {
    const seats = service === 'morning' || service === 'lunch' || service === 'night'
      ? plan.seating[service] : plan.seating.evening;
    this.regulars = seats.filter(i=>i!==reserved).map(i => new Visit(furniture,room,i));
    this.customer = reserved===undefined ? undefined : new Visit(furniture,{...room,guestLane:0},reserved);
    this.visits = this.customer ? [...this.regulars,this.customer] : this.regulars;
    for (const [i,guest] of this.visits.entries()) {
      guest.tick(30);
      guest.serve();
      if (guest!==this.customer) guest.tick(i*.87);
    }
  }

  get carrier() {
    if (!this.customer?.departing) return;
    const frame=this.customer.frame;
    if (frame) frame.alpha *= Math.max(0, Math.min(1, (room.rows-frame.y)*2));
    return frame;
  }

  tick(dt: number, reading = false) {
    const walking = this.regulars.find(g => g.active);
    const customer=this.customer;
    const reserve = customer?.departing || (reading && customer?.seated);
    if (customer?.departing) {
      // Hold the seated pose until the final line closes. Never recycle this visit.
      if (!reading && (!walking || walking.betweenVisits)) customer.tick(dt*1.65);
    } else if (customer?.seated) customer.tick(dt,true);
    if (this.customer?.hasOrder) this.customer.serve();
    for (const [i,guest] of this.regulars.entries()) {
      // Finish the current crossing before the handoff, holding new arrivals outside.
      if (reserve && guest.betweenVisits) continue;
      guest.tick(reserve && guest.active ? dt*1.65 : dt, !!walking || !!reserve || i !== this.next);
      if (guest.hasOrder) guest.serve();
    }
    if (walking?.seated) this.next = (this.next+1)%this.regulars.length;
  }

  get door() { return Math.max(...this.visits.map(g => g.door)); }

  get sightlines(): {x:number;y:number}[] {
    const points = this.visits.flatMap(v => v.seated ? [{x:v.seated.x,y:v.seated.y}] : []);
    const walker = this.walker;
    if (walker && walker.alpha>0) points.push(walker);
    const carrier=this.carrier;
    if (carrier && carrier.alpha>0) points.push(carrier);
    return points;
  }

  get walker() {
    const frame = this.regulars.find(g => g.active)?.frame;
    if (frame) frame.alpha *= Math.max(0, Math.min(1, (room.rows - frame.y) * 2));
    return frame;
  }
}
