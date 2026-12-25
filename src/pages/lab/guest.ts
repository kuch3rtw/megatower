import { entrance, seatHeight, poseHeight, size, points, type Item, type Room } from './layout';
import { findPath, facing } from "./path";

const looks = ['mechanic', 'courier'] as const;
export function guestPlace(items: Item[], room: Room, angle = 90, row = 1,
  table = items.find(item => item.kind === 'table')) {
  const rotated = angle === 0 || angle === 180;
  const side = angle < 180 ? 1 : -1;
  if (!table) return;
  const [width,height] = size(table);
  if (row >= (rotated ? width : height)) return;
  const edge = side === 1 ? -1 : rotated ? height : width;
  const kind = table.kind === 'bar' ? 'stool' : (table.kind === 'windowTable' || table.kind === 'soloTable') ? 'bench' : 'chair';
  if (kind === 'bench' && angle !== 0) return;
  const seat = items.find(item => item.kind === kind && item.angle === angle &&
    item.x === table.x + (rotated ? row : edge) && item.y === table.y + (rotated ? edge : row));
  if (!seat || (kind !== 'bench' && !points(items, items.indexOf(table), table, room)
    .some(p => p.x === seat.x && p.y === seat.y && !p.blocked))) return;
  const x = seat.x + .5 + (rotated ? 0 : .09*side);
  const y = seat.y + .5 + (rotated ? .09*side : 0);
  const dx = (rotated ? -.031 : .858)*side, dy = (rotated ? .858 : -.031)*side;
  return { table, seat, lift:seatHeight(seat)-poseHeight, x, y, rotated, side, bowl: { x: x + dx, y: y + dy, z: 1.19 } };
}

export type GuestState = 'waiting' | 'served' | 'eating' | 'finished';

const mealDuration = 7;

// Visual time for one meal.
export class Guest {
  private elapsed = Infinity;

  serve() {
    this.elapsed = 0;
  }

  tick(seconds: number) {
    this.elapsed += seconds;
  }

  get state(): GuestState {
    if (this.elapsed >= mealDuration) return 'waiting';
    if (this.elapsed >= 5.4) return 'finished';
    return this.elapsed % 1.8 < .65 ? 'served' : 'eating';
  }
}

export type GuestPlace = NonNullable<ReturnType<typeof guestPlace>>;

function planVisit(items: Item[], room: Room, index: number) {
  const door = entrance(room);
  door.x += room.guestLane ?? 0;
  // Approach chairs and the two ends of the booth from the side.
  for (const table of items.filter(item => item.kind === 'table' || item.kind === 'windowTable' || item.kind === 'soloTable' || (item.kind === 'bar' && item.angle === 90))) {
    for (const [angle,row] of [[90,1],[270,1],[90,0],[270,0],[0,0],[180,0],[0,1],[180,1]]) {
      const place = guestPlace(items,room,angle,row,table);
      if (!place) continue;
      const offset = row ? 1 : -1;
      const target = { x:place.seat.x + (place.rotated ? offset : 0),
        y:place.seat.y + (place.rotated ? 0 : offset), angle };
      // Counter stools pull out from the back into the continuous aisle.
      if (place.seat.kind === 'stool') {
        target.x = place.seat.x+1;
        target.y = place.seat.y;
      }
      const route = findPath(items,door,[target],room,room.landingDepth ? 0 : 3);
      if (route && index-- === 0) return {place, path:[{x:door.x,y:room.rows},door,...route.path]};
    }
  }
}

const start = .95, stride = .78, lower = .65, gap = .8;
const smooth = (t: number) => {
  const x = Math.max(0,Math.min(1,t));
  return x*x*(3-2*x);
};

export type GuestClip = 'arrival' | 'sit' | 'eat' | 'stand' | 'departure';

export class Visit {
  private time = 0;
  private leaving = false;
  private plan: ReturnType<typeof planVisit>;
  private meal = new Guest();

  constructor(items: Item[], room: Room, readonly index = 0) {
    this.plan = planVisit(items,room,this.index);
  }

  static preview(items: Item[], room: Room, clip: GuestClip) {
    const actor = new Visit(items,room);
    if (!actor.plan) return;
    const arrival = actor.duration-lower;
    const duration = clip === 'eat' ? mealDuration :
      clip === 'sit' || clip === 'stand' ? lower : arrival;
    actor.leaving = clip === 'departure' || clip === 'stand';
    return {actor,duration,seek(seconds: number) {
      if (clip === 'eat') {
        actor.time = actor.duration;
        actor.meal.serve();
        actor.meal.tick(seconds);
      } else if (actor.leaving) {
        const end = clip === 'stand' ? actor.duration : arrival;
        actor.time = end-Math.max(1e-6,seconds);
      } else {
        actor.time = (clip === 'sit' ? arrival : 0)+seconds;
      }
    }};
  }

  replan(items: Item[], room: Room) {
    const seated = this.seated;
    this.plan = planVisit(items,room,this.index);
    if (seated && seated.seat === this.plan?.place.seat && seated.table === this.plan.place.table) {
      this.time = this.duration;
      return;
    }
    this.time = 0;
    this.leaving = false;
    this.meal = new Guest();
  }

  private get duration() {
    return start + (this.plan?.path.length ?? 0)*stride + lower;
  }

  get tint() {
    return ['none','none','sepia(.4)','hue-rotate(95deg)','saturate(.27) brightness(1.16)','hue-rotate(80deg)','saturate(1.45) brightness(.84)','hue-rotate(-110deg)'][this.index] ?? 'none';
  }

  get look() { return looks[this.index % looks.length]; }

  get portrait() {
    if (!this.seated) return;
    return this.look + '_' + (this.state === 'eating' ? 12 : 11) + '_' + this.seated.seat.angle;
  }

  get available() { return !!this.plan; }
  get departing() { return this.leaving; }
  get betweenVisits() { return this.time < 0; }

  get active() {
    return !!this.plan && (this.leaving || this.time < this.duration);
  }

  get seated() {
    return this.active ? undefined : this.plan?.place;
  }

  get state() {
    return this.meal.state;
  }

  get hasOrder() {
    return !!this.seated && this.state === 'waiting';
  }

  takeCase() {
    if (!this.seated) return;
    this.meal = new Guest();
    this.leave();
  }

  leave() {
    if (this.hasOrder) this.leaving = true;
  }

  serve() {
    if (this.hasOrder) this.meal.serve();
  }

  tick(seconds: number, holdSeat = false) {
    if (!this.plan) return;
    if (this.seated) {
      if (holdSeat && this.state === 'finished') {
        this.meal.serve();
        return;
      }
      const dining = this.state !== 'waiting';
      this.meal.tick(seconds);
      if (dining && !holdSeat && this.meal.state === 'waiting') this.leaving = true;
    } else if (this.leaving) {
      this.time -= seconds;
      if (this.time <= 0) {
        this.leaving = false;
        this.time = -gap;
      }
    } else {
      this.time = Math.min(this.duration,this.time + seconds);
    }
  }

  // The door and sit/stand poses follow the same timeline in both directions.
  get door() {
    if (!this.plan) return 0;
    return smooth((this.time - .3)/.55) - smooth((this.time - start - stride)/.55);
  }

  get frame() {
    if (!this.active || !this.plan || this.time < 0) return;
    const {path,place} = this.plan;
    const progress = Math.max(0,(this.time-start)/stride);
    const i = Math.floor(progress);
    const { side, rotated } = place;
    const aisle = path[path.length-1];
    // Stand at the front corner, then shift back onto the cushion.
    const stool = place.seat.kind === 'stool';
    const x = place.x + (stool ? .18 : rotated ? (aisle.x-place.seat.x)*.17 : side*.26);
    const y = place.y + (stool ? 0 : rotated ? side*.26 : (aisle.y-place.seat.y)*.17);
    if (i >= path.length) {
      const t = smooth((this.time-this.duration+lower)/lower);
      const pose = 8 + Math.min(3,Math.floor(t*4));
      return {
        x:x+(place.x-x)*t, y:y+(place.y-y)*t,
        angle:place.seat.angle, sit:t, look:this.look, tint:this.tint, sprite:'guest_'+pose+'_'+place.seat.angle, alpha:1, rotated, lift:t*place.lift
      };
    }
    const a = path[i], b = path[i+1];
    const direction = this.leaving ? -1 : 1;
    const angle = b ? facing((b.x-a.x)*direction,(b.y-a.y)*direction)
      : facing((place.seat.x-a.x)*direction,(place.seat.y-a.y)*direction);
    const t = progress-i;
    const step = Math.floor(t*8);
    return {
      x:a.x+.5 + ((b ? b.x+.5 : x)-a.x-.5)*t,
      y:a.y+.5 + ((b ? b.y+.5 : y)-a.y-.5)*t,
      angle, sit:0, look:this.look, tint:this.tint, sprite:'guest_'+(this.leaving ? 7-step : step)+'_'+angle,
      alpha:smooth(this.time/.45), rotated:false, lift:0
    };
  }
}
