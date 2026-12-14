import { stages, type Room, cells, keyOf, names, points, specs, type Item } from './layout';
import { findPath, facing, type Cell } from './path';
import { stoveClip } from './kitchen';
import ren from './ren-v7/ren.json';

// Repeated 50 ms ticks can land just below a frame or task boundary.
const clockTolerance = 1e-9;
// [V7 pose, assembly layer]. Poses 3 and 6 are the low points of the wrist.
const chopping = [
  [28,0], [29,0], [30,0], [31,0], [2,1], [4,1],
  [3,2], [4,2], [5,2],
  [6,3], [7,3], [8,3],
  [6,4], [6,4],
] as const;
const boardTime = chopping.length * .08;
const stepTime = .6;
const orderDelay = 1.2;
const platingStart = boardTime + stepTime;
const prepDuration = platingStart + .84;
const liftTime = 2.4;
const startBoil = .6;
const simmerTime = 6;
const tasks = [
  ['stove', 'Варит лапшу', 3.2],
  ['setdown', 'Ставит миску', .8],
  ['komachi', 'Берёт овощи', 1.5],
  ['sink', 'Моет овощи', 2],
  ['prep', 'Собирает рамен', prepDuration],
  ['bar', 'Подаёт рамен', ren.serve.frames / ren.serve.fps],
] as const;

type Station = Exclude<typeof tasks[number][0], 'bar'>;

// Repeat only the working part of each motion. Reach and recovery play once.
const clips = {
  komachi: [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15],
  sink: [0,1,2,3, 4,5,6,7,8,9,10,11, 4,5,6,7,8,9,10,11, 3,2,1,0],
  stove: stoveClip,
  setdown: [16,17,18,19,20,21,22,23],
  board: chopping.map(([pose]) => pose),
  plate: [9,10,11,12,13,14,15,12,13,14,15],
};

function workPose(station: Station, seconds: number, duration: number) {
  seconds += clockTolerance;
  const phase = station === 'prep' ? (seconds < platingStart ? 'board' : 'plate') : station;
  const clip = clips[phase];
  const progress = phase === 'board' ? seconds/boardTime :
    phase === 'plate' ? (seconds-platingStart)/(duration-platingStart) : seconds/duration;
  const frame = Math.min(clip.length-1,Math.floor(progress*clip.length));
  return {station, index:clip[frame], greens:phase === 'board' ? chopping[frame][1] : undefined};
}

export function route(items: Item[], from: Cell, kind: Item['kind'] | 'setdown', room: Room = stages[0]) {
  const targets = items.flatMap((item,i) => {
    if (item.kind !== (kind === 'setdown' ? 'prep' : kind)) return [];
    const cells = points(items,i,item,room);
    // Select the bowl before filtering so a blocked bowl cannot redirect the drop to the board.
    const slots = kind === 'setdown' ? cells.slice(0,1) : kind === 'prep' ? cells.slice(1,2) : cells;
    return slots.filter(p => !p.guest && !p.blocked)
      .map(p => ({...p, angle:facing(...specs[keyOf(item)].npcFacing)}));
  });
  return findPath(items,from,targets,room);
}

const journeys = {
  transport:['stove','setdown'], walk:['prep','komachi'], raw:['komachi','sink'],
  washed:['sink','prep'], carry:['prep','bar'],
} as const;
export type ChefClip = Station | keyof typeof journeys | 'noodles' | 'transfer' | 'plate';

export class Chef {
  cell: Cell = {x:2,y:1};
  angle = 0;
  step = -1;
  elapsed = 0;
  path: Cell[] = [];
  blocked = '';
  servings = 0;
  prepared = false;
  parallel = false;
  private simmer = 0;
  private returning = false;

  get canStartBoil() {
    return !this.prepared && !this.parallel && (this.step < 0 ||
      (tasks[this.step][0] === 'stove' && (this.path.length > 0 || this.elapsed < liftTime)));
  }

  get unattended() {
    return this.parallel && (this.returning && this.path.length > 0 ||
      tasks[this.step]?.[0] === 'komachi' || tasks[this.step]?.[0] === 'sink');
  }
  private targetAngle = 0;
  private bowlCell?: Cell;

  constructor(private items: Item[], start = {x:2,y:1}, private room: Room = stages[0]) {
    const {columns,rows} = room;
    const free = Array.from({length:columns*rows},(_,i) => ({x:i%columns,y:Math.floor(i/columns)}))
      .filter(p => !items.some(item => cells(item).some(([x,y]) => x===p.x && y===p.y)));
    const distance = (p: Cell) => Math.abs(p.x-start.x)+Math.abs(p.y-start.y);
    this.cell = free.sort((a,b) => distance(a)-distance(b))[0];
  }

  static forecast(items: Item[], room: Room, start: Cell, prepared = false) {
    const actor = new Chef(items,start,room);
    actor.prepared = prepared;
    let seconds = orderDelay;
    let walking = 0;
    while (actor.step < tasks.length - 1) {
      actor.advance();
      const [kind,,duration] = tasks[actor.step];
      if (actor.blocked) return {blocked:actor.blocked};
      // Replace the initial approach with the trip from the counter below.
      const travel = kind === 'stove' ? 0 : actor.path.length * stepTime;
      seconds += duration + travel;
      // The step from board to bowl is already part of prepDuration.
      walking += travel + (actor.bowlCell ? stepTime : 0);
      actor.cell = actor.path.at(-1) ?? actor.cell;
      actor.path = [];
    }
    const back = route(items,actor.cell,'stove',room);
    if (!back) return {blocked:'Нет пути · ' + names.stove};
    const returnTime = back.path.length * stepTime;
    return {blocked:'', seconds:seconds + returnTime, walking:walking + returnTime};
  }

  // A separate actor samples the live poses without advancing the current order.
  static preview(items: Item[], room: Room, clip: ChefClip) {
    const trip = clip in journeys ? journeys[clip as keyof typeof journeys] : undefined;
    const kind = trip?.[1] ?? (clip === 'noodles' ? 'stove' :
      clip === 'plate' || clip === 'transfer' ? 'prep' : clip);
    const walking = !!trip;
    const origin = trip?.[0] ?? (kind === 'setdown' ? 'prep' : kind);
    const slots = items.flatMap((item,i) => item.kind === origin
      ? points(items,i,item,room).filter(p => !p.guest && !p.blocked) : []);
    const start = origin === 'prep' && kind === 'prep' ? slots.at(-1) : slots[0];
    if (!start) return;
    const actor = new Chef(items,start,room);
    actor.step = tasks.findIndex(task => task[0] === kind)-1;
    actor.advance();
    if (actor.blocked || (walking && !actor.path.length)) return;
    if (clip === 'transfer' && !actor.bowlCell) return;
    const path = [actor.cell,...actor.path];
    const offset = clip === 'noodles' ? liftTime : clip === 'plate' ? platingStart : clip === 'transfer' ? boardTime : 0;
    const duration = walking ? actor.path.length*stepTime :
      clip === 'stove' ? liftTime : clip === 'prep' ? boardTime : clip === 'transfer' ? stepTime : tasks[actor.step][2]-offset;
    return {actor,duration,seek(seconds: number) {
      if (walking) {
        const i = Math.floor(seconds/stepTime);
        actor.cell = path[i];
        actor.path = path.slice(i+1);
        actor.elapsed = seconds-i*stepTime;
      } else {
        actor.elapsed = offset+seconds;
      }
    }};
  }

  expand(room: Room) {
    this.room = room;
    // Existing paths stay valid because only new cells receive furniture.
    if (this.blocked) {
      this.blocked = '';
      this.goTo(this.step);
    }
  }

  private advance() {
    this.elapsed = 0;
    if (this.bowlCell) {
      this.cell = this.bowlCell;
      this.bowlCell = undefined;
    }
    if (this.step === tasks.length-1) {
      this.parallel = false;
      this.returning = false;
      this.simmer = 0;
      this.servings++;
      this.step = -1;
      return;
    }
    if (tasks[this.step]?.[0] === 'stove') this.returning = false;
    if (this.parallel && tasks[this.step]?.[0] === 'sink') {
      this.returning = true;
      this.goTo(0);
    } else if ((this.prepared || this.parallel) && tasks[this.step]?.[0] === 'setdown') {
      this.goTo(tasks.findIndex(([station]) => station === 'prep'));
    } else {
      this.goTo(this.step+1);
    }
  }

  private goTo(step: number) {
    this.elapsed = 0;
    this.step = step;
    const [kind] = tasks[step];
    const plan = route(this.items,this.cell,kind,this.room);
    if (!plan) {
      this.blocked = 'Нет пути · ' + (kind === 'setdown' ? 'Миска' : names[kind]);
      return;
    }
    if (kind === 'prep') {
      const prep = this.items.findIndex(item => item.kind === 'prep');
      const [bowl, board] = points(this.items,prep,this.items[prep],this.room);
      if (board && !board.blocked && !bowl.blocked) this.bowlCell = {x:bowl.x, y:bowl.y};
    }
    this.path = plan.path;
    this.targetAngle = plan.angle;
    if (!this.path.length) this.angle = plan.angle;
  }

  tick(seconds: number, hasOrder = true) {
    if (this.blocked || (this.step < 0 && !hasOrder)) return;
    if (this.unattended) this.simmer += seconds;
    if (this.returning && tasks[this.step]?.[0] === 'stove' && !this.path.length) {
      this.elapsed = Math.max(this.elapsed, liftTime - Math.max(0,simmerTime - this.simmer));
    }
    this.elapsed += seconds;
    if (this.path.length) {
      if (this.elapsed >= stepTime) {
        this.elapsed -= stepTime;
        this.cell = this.path.shift()!;
        if (!this.path.length) this.angle = this.targetAngle;
      }
    } else if (this.parallel && tasks[this.step]?.[0] === 'stove' && !this.returning &&
               this.elapsed + clockTolerance >= startBoil) {
      // Leave the pot on the burner and make the fridge → sink trip first.
      this.goTo(tasks.findIndex(([station]) => station === 'komachi'));
    } else if (this.elapsed + clockTolerance >= (this.step < 0 ? orderDelay : tasks[this.step][2])) {
      this.advance();
    }
  }

  private walking(next: Cell, t: number, kind: Item['kind'] | 'setdown', prep = 0) {
    const dx = next.x-this.cell.x, dy = next.y-this.cell.y;
    const angle = facing(dx,dy);
    const carry = kind === 'bar' ? angle : undefined;
    const stride = Math.min(7,Math.floor(t*8));
    const noodle = kind === 'setdown' ? 8+stride : undefined;
    const vegetables = (kind === 'sink' || (kind === 'prep' && !prep)) ? stride : undefined;
    const emptyBowl = kind === 'stove' ? 16+stride : undefined;
    const pose = noodle !== undefined ? 'noodles'+noodle : vegetables !== undefined ? 'greens'+vegetables :
      emptyBowl !== undefined ? 'stove'+emptyBowl : (carry === undefined ? 'walk' : 'carry')+stride;
    const label = kind === 'setdown' ? 'Несёт миску' : vegetables !== undefined ? 'Несёт овощи' :
      prep ? 'Собирает рамен' : 'В пути · '+names[kind];
    return {
      angle, pose, carry, noodle, vegetables, emptyBowl,
      bowlOnTable:kind === 'komachi' || kind === 'sink' || kind === 'prep',
      work:undefined, atCounter:false, serveFrame:0, serving:0, door:0, wash:0, boil:0, prep,
      x:this.cell.x+dx*t, y:this.cell.y+dy*t,
      sprite:pose+'_'+angle, label,
    };
  }

  get frame() {
    const frame = this.pose();
    if (this.unattended) {
      frame.boil = .2 + .49 * Math.min(1,this.simmer/simmerTime);
      frame.bowlOnTable = false;
    }
    return frame;
  }

  private pose() {
    const next = this.path[0];
    const task = tasks[this.step];
    if (next) return this.walking(next,this.elapsed/stepTime,task[0]);
    const label = this.blocked || (task?.[0] === 'stove' && this.elapsed+clockTolerance >= liftTime
      ? 'Кладёт лапшу в миску' : task?.[1] || 'Ждёт заказ');
    const work = task && task[0] !== 'bar' && !this.blocked
      ? workPose(task[0], this.elapsed, task[2]) : undefined;
    // Transfer at the stove, walk with a full bowl, then release it onto the scale.
    const noodle = work?.station === 'stove' && work.index >= 16 ? work.index-16 :
      work?.station === 'setdown' ? work.index : undefined;
    const vegetables = work?.station === 'komachi' && work.index >= 8 ? work.index :
      work?.station === 'sink' ? 16+work.index :
      work?.station === 'prep' && work.index >= 28 ? work.index : undefined;
    const bowlOnTable = work?.station === 'setdown' && work.index >= 20 ||
      task?.[0] === 'komachi' || task?.[0] === 'sink' || task?.[0] === 'prep';
    let pose = noodle !== undefined ? 'noodles'+noodle : work ? work.station+work.index : 'idle';
    // Both ends of the pickup are closed. Pause and speed share the task clock.
    const door = task?.[0] === 'komachi' && !this.blocked
      ? Math.min(6, Math.floor(Math.min(this.elapsed, task[2] - this.elapsed) / .07))
      : 0;
    const wash = task?.[0] === 'sink' && !this.blocked ? this.elapsed / task[2] : 0;
    const boil = task?.[0] === 'stove' && !this.blocked ? this.elapsed / task[2] : 0;
    // Leave time to reach for the ingredients and show the finished bowl.
    let prep = 0;
    if (work?.station === 'prep') {
      prep = work.greens ?? (this.elapsed < platingStart + .56 ? 6 : 7);
    }
    // Take one real step along the table between chopping and plating.
    const transfer = (this.elapsed-boardTime)/stepTime;
    if (work?.station === 'prep' && this.bowlCell && transfer >= 0 && transfer < 1) {
      return this.walking(this.bowlCell,transfer,'prep',prep);
    }
    let serving = 0;
    let serveFrame = 0;
    if (task?.[0] === 'bar' && !this.blocked) {
      serving = this.elapsed;
      const index = Math.floor((serving + clockTolerance) * ren.serve.fps);
      serveFrame = index + 1;
      pose = 'serve' + serveFrame;
    }
    // Keep his feet planted while the guest eats.
    const atCounter = serveFrame > 0 || (this.step < 0 && this.servings > 0);
    return {
      ...(this.bowlCell && transfer >= 1 ? this.bowlCell : this.cell),
      angle:this.angle, pose, work, noodle, vegetables, emptyBowl:undefined, bowlOnTable, atCounter, serveFrame, carry:undefined,
      serving, door, wash, boil, prep, sprite:pose+'_'+this.angle, label,
    };
  }
}
