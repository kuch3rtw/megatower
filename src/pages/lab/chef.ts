import { stages, type Room, inside, cells, keyOf, names, points, specs, type Item } from './layout';

type Cell = { x: number; y: number };
const directions = [[0,1],[1,0],[0,-1],[-1,0]];
const facing = (dx: number, dy: number) => directions.findIndex(([x,y]) => dx === x && dy === y)*90;


const tasks = [
  ['komachi', 'Берёт продукты', 1.5],
  ['sink', 'Моет зелень', 2],
  ['stove', 'Варит лапшу', 3.2],
  ['prep', 'Собирает рамен', 2.4],
  ['bar', 'Подаёт рамен', 2.6],
] as const;

export function route(items: Item[], from: Cell, kind: Item['kind'], room: Room = stages[0]) {
  const id = (p: Cell) => p.y*room.columns+p.x;
  const occupied = new Set(items.flatMap(item => cells(item).map(([x,y]) => id({x,y}))));
  const targets = items.flatMap((item,i) => item.kind !== kind ? [] :
    points(items,i,item,room).filter(p => !p.guest && !p.blocked)
      .map(p => ({...p, angle:facing(...specs[keyOf(item)].npcFacing)})));
  const queue = [{cell:from, path:[] as Cell[]}];
  const visited = new Set([id(from)]);
  for (const {cell,path} of queue) {
    const target = targets.find(p => id(p) === id(cell));
    if (target) return {path, angle:target.angle};
    for (const [dx,dy] of directions) {
      const next = {x:cell.x+dx,y:cell.y+dy};
      if (!inside(next.x,next.y,room) ||
          occupied.has(id(next)) || visited.has(id(next))) continue;
      visited.add(id(next));
      queue.push({cell:next,path:[...path,next]});
    }
  }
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
    this.path = plan.path;
    this.targetAngle = plan.angle;
    if (!this.path.length) this.angle = plan.angle;
  }

  tick(seconds: number) {
    if (this.blocked) return;
    this.elapsed += seconds;
    if (this.path.length) {
      if (this.elapsed >= .6) {
        this.elapsed -= .6;
        this.cell = this.path.shift()!;
        if (!this.path.length) this.angle = this.targetAngle;
      }
    } else if (this.elapsed >= (this.step < 0 ? 1.2 : tasks[this.step][2])) this.advance();
  }

  get frame() {
    const next = this.path[0];
    const task = tasks[this.step];
    if (next) {
      const dx = next.x-this.cell.x, dy = next.y-this.cell.y;
      const t = this.elapsed/.6;
      return {carry:task[0] === 'bar' ? facing(dx,dy) : undefined, serving:0, door:0, wash:0, boil:0, prep:0, x:this.cell.x+dx*t, y:this.cell.y+dy*t,
        sprite:'walk'+Math.floor(t*8)+'_'+facing(dx,dy), label:'В пути · '+names[task[0]]};
    }
    const label = this.blocked || task?.[1] || 'Ждёт заказ';
    let pose = 'idle';
    if (task && !this.blocked && this.elapsed>.14 && this.elapsed<task[2]-.14) {
      pose = ['cook','reach8','reach9','reach8'][Math.floor(this.elapsed*6)%4];
    }
    // Both ends of the pickup are closed. Pause and speed share the task clock.
    const door = task?.[0] === 'komachi' && !this.blocked
      ? Math.min(6, Math.floor(Math.min(this.elapsed, task[2] - this.elapsed) / .07))
      : 0;
    const wash = task?.[0] === 'sink' && !this.blocked ? this.elapsed / task[2] : 0;
    const boil = task?.[0] === 'stove' && !this.blocked ? this.elapsed / task[2] : 0;
    // Leave time to reach for the ingredients and show the finished bowl.
    const prep = task?.[0] === 'prep' && !this.blocked
      ? Math.min(7, Math.floor((this.elapsed + .12) / .30)) : 0;
    const serving = task?.[0] === 'bar' && !this.blocked ? this.elapsed : 0;
    if (task?.[0] === 'bar' && !this.blocked) {
      pose = serving < .38 ? 'serve' : serving < .8 ? 'cook' : 'idle';
    }
    return {...this.cell, carry:undefined, serving, door, wash, boil, prep, sprite:pose+'_'+this.angle, label};
  }
}
