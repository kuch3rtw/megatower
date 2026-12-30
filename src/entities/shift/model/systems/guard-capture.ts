import type { GuardHandle, GuardView } from '../guard';
import type { EventsCommands, PassagesView, PlayerView, VisionView } from '../ports';
import { detained } from '../guard-actions';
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
    const exposed = visible && (!g.passages.transit || g.passages.exposedAtTunnel);
    if (detained(owner, g.player.pos, exposed, dt, () => g.vision.reach(owner, g.player.pos))) {
      g.lose(owner === g.watch ? 'Рэна задержал дежурный приёмки' : 'Рэна задержал патрульный');
      g.events.clearMessage();
      return true;
    }
    return false;
  }
}
