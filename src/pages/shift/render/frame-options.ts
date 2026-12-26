import type { Intent } from '../runtime/intent';
import type { Hint, Item, Point } from '../../../entities/shift';
import type { Aim } from '../../../features/shift-controls';

export interface FrameOptions {
  intro?: 'hall' | 'vent' | 'bay';
  effect?: import('../runtime/consequence').Consequence;
  arc?: Point & { below: boolean; target?: Point; steps?: readonly Point[] };
  preview?: () => Intent | undefined;
  selection?: Intent;
  selected?: Item;
  access?: '09' | '10';
  aim?: Aim;
  trail?: Point[];
  throwAt?: Point;
  hint?: Hint;
  showAdvice?: boolean;
  feedback?: boolean;
}
