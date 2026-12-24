import type { EquipmentView, EventsCommands, PatrolView, PlayerCommands, PlayerView, VisionView } from '../ports';
import { fixed } from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly player: Pick<PlayerView, 'hidden' | 'pos'> & Pick<PlayerCommands, 'exitLocker' | 'toggleHiding'>;
  readonly events: Pick<EventsCommands, 'clearMessage' | 'play' | 'respond' | 'showEffect'>;
  readonly time: number;
  readonly patrol: Pick<PatrolView, 'mode'>;
  readonly capture: boolean;
  readonly watch?: { readonly visible: boolean };
  readonly equipment: Pick<EquipmentView, 'cloakLeft'>;
  readonly vision: Pick<VisionView, 'sees'>;
  readonly patrolGuard: { resetSuspicion(): void };
};

export class Locker extends SessionSystem<Dependencies> {
  leaveLocker(paused: boolean) {
    const g = this.context;
    g.player.exitLocker(paused);
    if (paused) return;
    g.events.showEffect({ item: 'locker', kind: 'use', p: g.player.pos, q: fixed.locker, t: g.time });
    g.events.play('power');
    g.events.clearMessage();
  }
  toggleLocker() {
    const g = this.context;
    if (!g.player.hidden && (g.patrol.mode === 'aim' || (g.capture && g.watch?.visible) || (!g.equipment.cloakLeft && g.vision.sees(g.player.pos)))) {
      g.events.respond('locker', 'denied', 'Рэн на виду', 'Охранник видит тебя');
      return false;
    }
    g.player.toggleHiding();
    g.patrolGuard.resetSuspicion();
    return true;
  }
}
