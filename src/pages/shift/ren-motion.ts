import { entrance, type Point, type MissionEffect } from '../../entities/shift';
import { ActorRig, MissionCues, Pose, type DuctPose, type SeatPose } from './actor-rig';
import type { Kit } from './kit';

// Preserve the original idle gaze and standing position on the workshop platform.
const platform = { x: 6, y: 7 };

export class RenMotion extends ActorRig {
  private readonly cues = new MissionCues();
  private readonly pose = new Pose(entrance.p);

  constructor(private readonly kit: Readonly<Kit>) { super(); }

  update(time: number, facing: number, pos: Point = platform, moving = false, quiet = false,
    action?: SeatPose | DuctPose, carrying = false, railProgress?: number, effect?: MissionEffect) {
    const { pose, kit } = this;
    pose.pos = pos;
    pose.facing = facing;
    pose.moving = moving;
    pose.quiet = quiet;
    pose.loadout = kit.loadout;
    pose.armor = kit.armored;
    pose.chance = kit.loadout.includes('chance');
    this.cues.effect = effect;
    this.cues.carrying = carrying;
    this.cues.crossing = this.cues.vault = railProgress !== undefined;
    this.cues.progress = railProgress ?? 0;
    this.animate(this, time, pose, this.cues, action);
  }
}
