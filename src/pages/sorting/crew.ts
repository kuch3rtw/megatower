import type { Guard } from '../../entities/shift';
import { ActorRig, MissionCues, Pose, type SeatPose } from '../shift/actor-rig';
import { RenMotion } from '../shift/ren-motion';

export type Operator = {
  listening?:boolean; p:number[]; face:number; clock:number; state:string; way:number[][];
};

// The mission measures angles from +X. The warehouse rig looks along +Y.
export class PatrolMotion extends ActorRig {
  private readonly pose = new Pose({x:0,y:0});
  private readonly cues = new MissionCues();

  update(time:number, [x,y,angle,wait=0]:number[], dark:boolean, npc?:Guard) {
    const {pose,cues} = this;
    pose.pos = {x,y};
    pose.facing = Math.PI/2-angle;
    pose.moving = !wait;
    cues.mode = npc?.pursuit ? 'pursue' : npc?.sound ? 'investigate' : 'patrol';
    cues.started = true;
    cues.power = !dark;
    cues.wait = !!wait;
    cues.npc = npc ?? {step:0, wait, suspicion:0, heardAt:0, stop:{p:pose.pos,face:pose.facing,wait}};
    this.animate(this,time,pose,cues);
  }
}

function smooth(value:number) {
  const x = Math.min(1,Math.max(0,value));
  return x*x*(3-2*x);
}

export function workstation({state,clock}:Pick<Operator,'state'|'clock'>):SeatPose | undefined {
  const progress = smooth(clock/.48);
  const sit = state==='sit' ? 1 : state==='rise' ? 1-progress : state==='sitdown' ? progress : 0;
  const inspect = state==='inspect';
  const repair = state==='fix';
  if (!sit && !inspect && !repair) return;
  const reach = inspect ? smooth(clock/.28)*smooth((1.15-clock)/.3)
    : repair ? smooth(clock/.32)*(.76+.18*Math.sin(clock*5)) : 0;
  // Top of the stool in sorting_kit.stool, in floor units.
  return {sit,height:.755,desk:true,crouch:0,reach,slide:repair ? .28 : 0,door:0};
}

export class Crew {
  readonly guards = [new PatrolMotion(),new PatrolMotion()];
  readonly operator = new RenMotion({loadout:[],armored:false});

  updateOperator(time:number, staff:Operator) {
    const [x,y] = staff.p;
    this.operator.update(time,staff.face*Math.PI/2,{x,y},!!staff.way.length && !staff.listening,false,staff.listening ? undefined : workstation(staff));
  }
}
