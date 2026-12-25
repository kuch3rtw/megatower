import { ductPosition, entrance, fixed, tunnelCover, type Game, type Guard } from '../../entities/shift';
import { ActorRig, MissionCues, Pose } from './actor-rig';

export { badgeOffset } from './actor-rig';

// Only the mission adapter knows how simulation state maps to gestures.
export class Motion extends ActorRig {
  private readonly pose = new Pose(entrance.p);
  private readonly cues = new MissionCues();

  constructor(readonly watch: boolean) { super(); }

  update(g: Game, previewTime = 0, npc: Guard | undefined = this.watch ? g.patrolGuard : undefined) {
    const t = g.started ? g.lift.animationTime : previewTime;
    const { pose, cues } = this;
    const { player, equipment, ventilation, passages, cargo } = g;
    cues.started = g.started;
    cues.power = g.props.power;
    cues.effect = g.events.effect;
    cues.firedAt = g.aim.fired?.t;
    cues.npc = npc;
    if (npc) {
      const patrol = npc === g.patrolGuard;
      const attendant = npc === g.watch;
      pose.pos = npc.pos;
      pose.facing = npc.heading;
      pose.moving = patrol && !!g.patrol.next;
      cues.mode = patrol ? g.patrol.mode : npc.sound ? 'investigate' : 'duty';
      cues.wait = npc.wait > 0 || (attendant && !!g.watch?.talking);
      cues.departing = g.lift.departing;
      cues.card = npc.badgeLift(g);
      cues.badge = !!npc.badge(g);
      cues.speaking = !!g.watch?.talking && g.watch.speech(g.time)?.second === attendant;
      cues.reporting = g.time < g.radio.reportUntil && g.radio.radioSender === attendant;
      cues.onRadio = patrol && g.patrol.onRadio;
      cues.checkingHatch = cues.mode === 'search' && g.hatch.checkingHatch;
      cues.searchingBelow = cues.mode === 'aim' && g.hatch.searchingBelow;
      cues.targetLow = player.quiet;
      cues.carrying = patrol && cargo.parcel.kind === 'guard';
    } else {
      pose.pos = ventilation.inside ? ductPosition(player.pos) : g.door10.doorwayPosition;
      pose.facing = player.facing;
      pose.moving = !g.lift.ascending && (!!player.route.length || g.door10.progress < 1) && !passages.transit;
      pose.quiet = ventilation.changingFloor
        ? ventilation.descent > .8 || (player.quiet && ventilation.descent < .12)
        : player.quiet || ventilation.inside;
      pose.glanceAt = g.patrolGuard.pos;
      pose.loadout = g.loadout;
      pose.armor = equipment.armor;
      pose.chance = equipment.chanceReady;
      cues.visible = g.patrolGuard.visible;
      cues.stepping = !passages.transit && g.time < .32 && g.started;
      cues.interruptIdle = !!passages.transit || player.hidden;
      cues.danger = g.vision.danger || !!equipment.bolt && t <= equipment.bolt.lands + 1;
      cues.pickup = cues.effect?.item === 'case' && cues.effect.q !== fixed.case;
      cues.repair = cues.effect?.item === 'service' && ventilation.inside;
      cues.carrying = cargo.carried;
      cues.tossAt = cargo.parcel.kind === 'flight' ? cargo.parcel.start : undefined;
      cues.boltAt = equipment.bolt?.launched;
      const crossing = !!passages.transit && !passages.beforeVault;
      cues.crossing = crossing;
      const f = cues.progress = passages.progress;
      cues.vault = crossing && passages.transit?.id === 'rail';
      cues.drop = crossing && ventilation.changingFloor ? ventilation.descent : 0;
      cues.height = ventilation.ladderHeight;
      cues.crawl = crossing && passages.transit?.id === 'tunnel'
        ? Math.min(f / tunnelCover.start, (1 - f) / (1 - tunnelCover.end)) : 0;
    }
    this.animate(g, t, pose, cues);
  }
}
