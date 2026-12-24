import type { GuardHandle, GuardObservation } from '../guard';
import type {
  AimCommands, ChaseCommands, EquipmentCommands, EquipmentView, EventsCommands, HatchView,
  PassagesView, PatrolCommands, PatrolView, PlayerView, ReceivingDoorView, SecurityView,
} from '../ports';
import { Point, dist, angle, round, gear, cloakDuration, fixed, passages, otherSide } from '../world';
import { SessionSystem } from './mission-system';

type ResponseContext = {
  readonly patrolGuard: GuardHandle;
  readonly capture: boolean;
  readonly patrol: Pick<PatrolView, 'mode'> & Pick<PatrolCommands, 'assign' | 'rememberRackExit' | 'takeRackLead'>;
  readonly hatch: Pick<HatchView, 'searchingBelow'>;
  readonly player: Pick<PlayerView, 'facing' | 'pos'>;
  readonly passages: Pick<PassagesView, 'progress' | 'transit'>;
  readonly chase: Pick<ChaseCommands, 'follow'>;
  readonly equipment: Pick<EquipmentView, 'chanceReady' | 'cloakLeft'> & Pick<EquipmentCommands, 'useChance'>;
  readonly events: Pick<EventsCommands, 'clearMessage' | 'note' | 'play' | 'record'>;
  readonly security: Pick<SecurityView, 'alarm'>;
  readonly door10: Pick<ReceivingDoorView, 'hallTarget'>;
  readonly aim: Pick<AimCommands, 'acquire' | 'advance' | 'cancelShot'>;
};

export class GuardResponse extends SessionSystem<ResponseContext> {
  // Infer the other exit from the last visible approach. Ren may still
  // stop, double back or take a different route behind cover.
  private observedRackExit() {
    const g = this.context;
    // Ignore a fleeting glimpse. A sustained suspicion is enough to check
    // the opening, even if it wasn't enough to identify Ren.
    if (g.patrolGuard.suspicion < 0.4 || g.hatch.searchingBelow) return;
    if (g.passages.transit?.id === 'tunnel') return g.passages.progress < 0.5 ? g.passages.transit.to : undefined;
    for (const entrance of passages.tunnel) {
      if (dist(g.player.pos, entrance) <= 1 && Math.cos(angle(g.player.pos, entrance) - g.player.facing) > 0.8)
        return otherSide('tunnel', entrance);
    }
  }
  react({ visible, distance, contact, identified }: GuardObservation, dt: number) {
    const g = this.context;
    if (g.patrolGuard.inside || g.patrolGuard.pursuit?.crossing) {
      if (g.patrolGuard.pursuit || identified) g.chase.follow(g.patrolGuard, dt, contact);
      return;
    }
    const lead = g.patrol.takeRackLead();
    if (g.patrolGuard.pursuit) {
      g.chase.follow(g.patrolGuard, dt, contact);
      return;
    }
    if (identified && g.patrol.mode !== 'aim') {
      if (g.capture) return this.capture(dt, contact);
      if (g.equipment.chanceReady) return this.escape();
      g.aim.acquire(distance);
    }
    if (!visible && !contact) return this.loseContact(lead);
    if (visible) g.patrol.rememberRackExit(this.observedRackExit());
    if (g.patrol.mode === 'aim') g.aim.advance(dt, contact);
  }

  private capture(dt: number, contact: boolean) {
    const g = this.context;
    if (!g.hatch.searchingBelow) return g.chase.follow(g.patrolGuard, dt, contact);
    // A flashlight reveals Ren through the hatch, but the guard cannot grab him.
    g.patrolGuard.resetSuspicion();
    g.patrol.assign('investigate', fixed.service, 1.2);
  }

  private escape() {
    const g = this.context;
    g.equipment.useChance();
    g.patrolGuard.loseSight();
    g.patrolGuard.resetSuspicion();
    if (g.hatch.searchingBelow) g.patrol.assign('report', g.patrolGuard.pos, 2.8);
    else g.patrol.assign('investigate', round(g.player.pos), cloakDuration);
    g.events.record(gear.chance);
    g.events.play('vent');
    g.events.clearMessage();
  }

  private loseContact(lead?: Point) {
    const g = this.context;
    const lostAim = g.patrol.mode === 'aim';
    if (lostAim) {
      g.patrolGuard.resetSuspicion();
      g.aim.cancelShot();
      if (g.security.alarm) {
        g.patrol.assign('respond', round(g.door10.hallTarget));
        return;
      }
      g.events.play('radio');
    }
    // Never track a hidden player. Check the predicted exit or report in place.
    if (lead && !g.security.alarm && !g.equipment.cloakLeft) g.patrol.assign('checkExit', lead);
    else if (lostAim) {
      g.patrol.assign('report', g.patrolGuard.pos, 2.8);
      g.events.note('Контакт потерян. Есть время уйти', 'feedback', 'Контакт потерян');
    }
  }
}
