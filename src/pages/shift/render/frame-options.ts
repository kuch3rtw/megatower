import type { Intent } from '../runtime/intent';
import type { Hint, Item, Point } from '../../../entities/shift';
import type { Aim } from '../../../features/shift-controls';

export interface FrameOptions {
  arc?: Point & { below: boolean; steps?: readonly Point[] };
  preview?: () => Intent | undefined;
  selected?: Item;
  aim?: Aim;
  trail?: Point[];
  throwAt?: Point;
  hint?: Hint;
  showAdvice?: boolean;
  feedback?: boolean;
}
