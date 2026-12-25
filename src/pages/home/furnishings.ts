import plan from './quarters.json';
import { project } from '../lab/camera';
import { rooms } from './route';
import { ease } from './transit';

export const { actions, stool } = plan;
export type Fixture = keyof typeof actions;
export const names = { bunk:'Кровать', safe:'Сейф', desk:'Компьютер', board:'Доска Рэна' };
export const use = { bunk:'Сесть', safe:'Открыть', desk:'Сесть', board:'Осмотреть' };
export const hints = { bunk:'У окна', safe:'Личный тайник', desk:'Терминал K-17', board:'Схема и заметки' };
export function focus(id:Fixture) {
  const [x,y,z] = actions[id].focus;
  return project(rooms[0],x,y,z);
}

// Local axes of the two walls on screen. The board and the terminal overlap
// horizontally but occupy different elevations on the same wall.
export function fixtureAt(u:number,v:number,slide=0) {
  const [kx,ky]=project(rooms[0],stool.x,.75,1);
  if (Math.abs(u-kx)<78 && Math.abs(v-ky-(u-kx)*.5)<37) return 'desk';
  if (slide) {
    const [sx,sy]=project(rooms[0],stool.x,stool.park+slide*(stool.out-stool.park),stool.height);
    if (((u-sx)/58)**2+((v-sy)/32)**2<1) return 'desk';
  }
  let nearest: Fixture | undefined, distance = 1;
  for (const id of Object.keys(actions) as Fixture[]) {
    const [x,y] = focus(id), dx=u-x, dy=v-y;
    const d = id==='bunk' ? (dx/165)**2 + ((dy+dx*.5)/105)**2 :
      (dx/(id==='board'?155:97))**2 + ((dy-dx*.5)/(id==='desk'?76:96))**2;
    if (d<distance) { nearest=id; distance=d; }
  }
  return nearest;
}

const phase = (p:number,a:number,b:number) => ease(Math.min(1,Math.max(0,(p-a)/(b-a))));
const durations = { bunk: .85, desk: 1.55, safe: 1.05, board: .48 };
export class FurnitureAction {
  current?: Fixture;
  progress = 0;
  private reversing = false;
  private waking?: number;
  wake() {
    this.start('bunk');
    this.progress=1;
    this.waking=0;
  }
  get leaving() { return this.reversing; }
  leave() { if (this.waking===undefined) this.reversing = !!this.current; }
  start(id:Fixture) {
    this.waking=undefined;
    this.current=id;
    this.reversing=false;
    this.progress=0;
  }
  tick(dt:number) {
    if (!this.current) return;
    // A destination can already be queued, but keep the legs on the bed until the turn.
    if (this.waking!==undefined) {
      this.waking+=dt;
      if (this.waking<1.65) return;
      dt=this.waking-1.65;
      this.waking=undefined;
      this.reversing=true;
    }
    const duration = durations[this.current];
    const prev = this.progress;
    this.progress=Math.min(1,Math.max(0,prev+(this.leaving?-dt:dt)/duration));
    if (this.leaving && !this.progress) {
      this.current=undefined;
      this.reversing=false;
    }
    if (prev<1 && this.progress===1) return this.current;
  }
  get slide() { return this.current==='desk' ? phase(this.progress,.14,.53) : 0; }
  get door() { return this.current==='safe' ? phase(this.progress,.34,.94) : 0; }
  get pose() {
    const p=this.progress, desk=this.current==='desk';
    const sit=desk ? phase(p,.56,1) : this.current==='bunk' ? phase(p,.22,1) : 0;
    const reach=desk ? phase(p,.06,.24)*(1-phase(p,.45,.68)) : 0;
    const crouch=this.current==='safe' ? phase(p,.05,.48) : 0;
    const t=this.waking ?? 1.65;
    const recline=1-phase(t,.12,1.07), legs=1-phase(t,1.01,1.53);
    const turn=1-phase(t,.62,1.46);
    const {at,rest}=actions.bunk;
    return {
      recline, legs, turn, sit, desk, reach, crouch, door:this.door, slide:this.slide,
      height:desk ? stool.height : actions.bunk.seatHeight,
      // Step back before pulling the stool out, then settle over the seat.
      dx:this.current==='bunk' ? -.31*sit+turn*(rest[0]-at.x-.5+.31) : crouch*.08,
      dy:desk ? .41*phase(p,0,.45)*(1-sit)+(stool.out-1.5)*sit : crouch*.19+turn*(rest[1]-at.y-.5),
    };
  }
}
