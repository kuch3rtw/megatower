import type { ShiftRen } from '../../runtime/ren';
import { fixtures, type Game } from '../../../../entities/shift';
import type { Practice } from '../Dialogs';
import type { ContextCommand } from './panel';

type Controls = {
  g: Game;
  ren: Pick<ShiftRen, 'stop' | 'cancel' | 'interact'>;
  practice?: Practice;
  reset(start: boolean, room?: Practice): void;
  clearAim(): void;
  openMap(): void;
};

export function dispatchContext(command: ContextCommand, { g, ren, practice, reset, clearAim, openMap }: Controls): void {
  if (typeof command === 'object') return ren.interact(command);
  switch (command) {
    case 'setup': return reset(false);
    case 'restart': return reset(true, practice);
    case 'retry': return reset(!!practice, practice);
    case 'cancel': return clearAim();
    case 'map': return openMap();
    case 'stop': return ren.stop();
    case 'resetIntent': return ren.cancel();
    case 'walkOnly':
      g.player.cancelItem();
      return;
    case 'back': g.passages.leaveTunnel(true); return;
    case 'forward': g.passages.leaveTunnel(); return;
    case 'hold': g.passages.holdTunnel(); return;
    case 'pull': g.actions.use('case', true); return;
    case 'push': fixtures.cart.activate(g, false, -1); return;
    default: command satisfies never;
  }
}
