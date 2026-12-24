import type { Game, Hint, HintMode, InteractionId, Item, MessageKind, RelayAction } from '../../../../entities/shift';
import type { Aim } from '../../../../features/shift-controls';

export type ContextInput<State = Game> = {
  g: State;
  paused: boolean;
  aim: Aim;
  guide: boolean;
  hintMode: HintMode;
  hint?: Hint;
  priority?: '09' | '10' | 'case' | 'lift';
};

export type ContextCommand =
  | 'setup' | 'restart' | 'retry' | 'stop' | 'walkOnly' | 'cancel' | 'map'
  | 'back' | 'forward' | 'hold' | 'pull' | 'push'
  | { kind: 'vent'; id: RelayAction }
  | { kind: 'activate'; id: InteractionId }
  | { kind: 'use'; id: Item };

type Description = { name: string; sub: string; title: MessageKind; detail: MessageKind };
type Action = { label: string; command: ContextCommand; variant: 'primary' | 'cancel' | 'default' };

export class ContextPanel {
  description?: Description;
  readonly buttons: Action[] = [];

  text(name: string, sub: string, title: MessageKind = 'advice', detail: MessageKind = 'advice') {
    this.description = { name, sub, title, detail };
  }

  button(label: string, command: ContextCommand, variant: Action['variant'] = 'default') {
    this.buttons.push({ label, command, variant });
  }
}

export type ContextRule<State = Game> = (input: ContextInput<State>, panel: ContextPanel) => boolean;
