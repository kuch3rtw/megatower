import type { Hint, Item, Point } from '../../../entities/shift';
import type { Aim } from '../../../features/shift-controls';

export interface FrameOptions {
  selected?: Item;
  aim?: Aim;
  trail?: Point[];
  throwAt?: Point;
  hint?: Hint;
  showAdvice?: boolean;
  feedback?: boolean;
}
