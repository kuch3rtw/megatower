import { stages, type Room, cells, keyOf, names, points, specs, type Item } from './layout';
import { findPath, facing, type Cell } from './path';
import ren from './ren-v7/ren.json';

// Repeated 50 ms ticks can land just below a frame or task boundary.
const clockTolerance = 1e-9;
const boardTime = .96;
const stepTime = .6;
const platingStart = boardTime + stepTime;
const prepDuration = 2.4;
const tasks = [
  ['komachi', 'Берёт продукты', 1.5],
  ['sink', 'Моет зелень', 2],
  ['stove', 'Варит лапшу', 3.2],
  ['prep', 'Собирает рамен', prepDuration],
  ['bar', 'Подаёт рамен', ren.serve.frames / ren.serve.fps],
] as const;

type Station = Exclude<typeof tasks[number][0], 'bar'>;

// Repeat only the working part of each motion. Reach and recovery play once.
const clips = {
  komachi: [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15],
  sink: [0,1,2,3, 4,5,6,7,8,9,10,11, 4,5,6,7,8,9,10,11, 12,13,14,15],
  stove: [0,1,2,3,4,5,6,7,8,9,10,11, 10,9,8,7,6,5,4, 5,6,7,8,9,10,11, 12,13,14,15],
  board: [0,1,2,3,4,5,3,4,5,6,7,8],
  plate: [9,10,11,12,13,14,15,12,13,14,15],
};

function workPose(station: Station, seconds: number, duration: number) {
  const phase = station === 'prep' ? (seconds < platingStart ? 'board' : 'plate') : station;
  const clip = clips[phase];
  const progress = phase === 'board' ? seconds/boardTime :
    phase === 'plate' ? (seconds-platingStart)/(duration-platingStart) : seconds/duration;
  const frame = Math.min(clip.length-1,Math.floor(progress*clip.length));
  return {station, index:clip[frame]};
}

export function route(items: Item[], from: Cell, kind: Item['kind'], room: Room = stages[0]) {
  const targets = items.flatMap((item,i) => {
    if (item.kind !== kind) return [];
    const free = points(items,i,item,room).filter(p => !p.guest && !p.blocked);
    // Prep work cells are listed bowl first, board second. Start by the greens.
    const slots = kind === 'prep' ? free.slice(-1) : free;
    return slots.map(p => ({...p, angle:facing(...specs[keyOf(item)].npcFacing)}));
  });
  return findPath(items,from,targets,room);
}

export class Chef {
  cell: Cell = {x:2,y:1};
  angle = 0;
  step = -1;
  elapsed = 0;
  path: Cell[] = [];
  blocked = '';
  servings = 0;
  private targetAngle = 0;
  private bowlCell?: Cell;

  constructor(private items: Item[], start = {x:2,y:1}, private room: Room = stages[0]) {
    const {columns,rows} = room;
    const free = Array.from({length:columns*rows},(_,i) => ({x:i%columns,y:Math.floor(i/columns)}))
      .filter(p => !items.some(item => cells(item).some(([x,y]) => x===p.x && y===p.y)));
    const distance = (p: Cell) => Math.abs(p.x-start.x)+Math.abs(p.y-start.y);
    this.cell = free.sort((a,b) => distance(a)-distance(b))[0];
  }

  expand(room: Room) {
    this.room = room;
    // Existing paths stay valid because only new cells receive furniture.
    if (this.blocked) {
      this.blocked = '';
      this.step--;
      this.advance();
    }
  }

  private advance() {
    this.elapsed = 0;
    if (this.bowlCell) {
      this.cell = this.bowlCell;
      this.bowlCell = undefined;
    }
    if (this.step === tasks.length-1) {
      this.servings++;
      this.step = -1;
      return;
    }
    const [kind] = tasks[++this.step];
    const plan = route(this.items,this.cell,kind,this.room);
    if (!plan) {
      this.blocked = 'Нет пути · ' + names[kind];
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
    this.elapsed += seconds;
    if (this.path.length) {
      if (this.elapsed >= stepTime) {
        this.elapsed -= stepTime;
        this.cell = this.path.shift()!;
        if (!this.path.length) this.angle = this.targetAngle;
      }
    } else if (this.elapsed + clockTolerance >= (this.step < 0 ? 1.2 : tasks[this.step][2])) {
      this.advance();
    }
  }

  private walking(next: Cell, t: number, kind: Item['kind'], prep = 0) {
    const dx = next.x-this.cell.x, dy = next.y-this.cell.y;
    const angle = facing(dx,dy);
    const carry = kind === 'bar' ? angle : undefined;
    const pose = (carry === undefined ? 'walk' : 'carry')+Math.min(7,Math.floor(t*8));
    return {
      angle, pose, carry, work:undefined, atCounter:false, serveFrame:0, serving:0, door:0, wash:0, boil:0, prep,
      x:this.cell.x+dx*t, y:this.cell.y+dy*t,
      sprite:pose+'_'+angle, label:prep ? 'Собирает рамен' : 'В пути · '+names[kind],
    };
  }

  get frame() {
    const next = this.path[0];
    const task = tasks[this.step];
    if (next) return this.walking(next,this.elapsed/stepTime,task[0]);
    const label = this.blocked || task?.[1] || 'Ждёт заказ';
    const work = task && task[0] !== 'bar' && !this.blocked
      ? workPose(task[0], this.elapsed, task[2]) : undefined;
    let pose = work ? work.station+work.index : 'idle';
    // Both ends of the pickup are closed. Pause and speed share the task clock.
    const door = task?.[0] === 'komachi' && !this.blocked
      ? Math.min(6, Math.floor(Math.min(this.elapsed, task[2] - this.elapsed) / .07))
      : 0;
    const wash = task?.[0] === 'sink' && !this.blocked ? this.elapsed / task[2] : 0;
    const boil = task?.[0] === 'stove' && !this.blocked ? this.elapsed / task[2] : 0;
    // Leave time to reach for the ingredients and show the finished bowl.
    let prep = 0;
    if (work?.station === 'prep') {
      prep = this.elapsed < platingStart ? Math.min(4,Math.floor((this.elapsed+.12)/.30))
        : 5 + Math.floor(3*(this.elapsed-platingStart)/(prepDuration-platingStart));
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
      angle:this.angle, pose, work, atCounter, serveFrame, carry:undefined,
      serving, door, wash, boil, prep, sprite:pose+'_'+this.angle, label,
    };
  }
}
