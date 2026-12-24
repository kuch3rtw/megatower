import { fixtures, type Game, type Item } from '../../../../entities/shift';
import type { Practice } from '../Dialogs';
import type { ContextCommand } from './panel';

type Controls = {
  g: Game;
  practice?: Practice;
  reset(start: boolean, room?: Practice): void;
  clearAim(): void;
  openMap(): void;
  act(id: Item): void;
};

export function dispatchContext(command: ContextCommand, { g, practice, reset, clearAim, openMap, act }: Controls): void {
  if (typeof command === 'object') {
    switch (command.kind) {
      case 'vent': g.ventilation.operate(command.id); return;
      case 'activate': fixtures[command.id].activate(g); return;
      case 'use': act(command.id); return;
    }
  }
  switch (command) {
    case 'setup': return reset(false);
    case 'restart': return reset(true, practice);
    case 'retry': return reset(!!practice, practice);
    case 'cancel': return clearAim();
    case 'map': return openMap();
    case 'stop': return g.player.stop();
    case 'walkOnly':
      g.player.cancelItem();
      return;
    case 'back': g.passages.leaveTunnel(true); return;
    case 'forward': g.passages.leaveTunnel(); return;
    case 'hold': g.passages.holdTunnel(); return;
    case 'pull': g.actions.use('case', true); return;
    case 'push': fixtures.cart.activate(g, false, 1); return;
    default: command satisfies never;
  }
}
