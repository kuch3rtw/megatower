import type { GuardHandle, GuardView } from '../guard';
import type { EventsCommands, PassagesView, PlayerView, VisionView } from '../ports';
import { dist, gripTime } from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly events: Pick<EventsCommands, 'clearMessage'>;
  lose(reason: string): void;
  readonly passages: Pick<PassagesView, 'exposedAtTunnel' | 'transit'>;
  readonly player: Pick<PlayerView, 'pos'>;
  readonly vision: Pick<VisionView, 'reach'>;
  readonly watch?: GuardView;
};

export class GuardCapture extends SessionSystem<Dependencies> {
  tryGrab(owner: GuardHandle, visible: boolean, dt: number) {
    const g = this.context;
    const here = owner.pos;
    // A sight line across a low railing does not allow a grab through it.
    const close = visible && (!g.passages.transit || g.passages.exposedAtTunnel) &&
      dist(here, g.player.pos) < .69 && g.vision.reach(owner, g.player.pos);
    if (owner.holdContact(close, dt) >= gripTime) {
      g.lose(owner === g.watch ? 'Рэна задержал дежурный приёмки' : 'Рэна задержал патрульный');
      g.events.clearMessage();
      return true;
    }
    return false;
  }
}
