import type { ReceivingDoorView, VentilationView } from '../ports';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly delivery: boolean;
  readonly watch?: object;
  readonly door10: Pick<ReceivingDoorView, 'inside'>;
  readonly ventilation: Pick<VentilationView, 'changingFloor' | 'inside'>;
};

export class ControlZone extends SessionSystem<Dependencies> {
  get receiving() {
    const g = this.context;
    return (g.delivery || !!g.watch) && g.door10.inside && !g.ventilation.changingFloor;
  }
  get warehouse() {
    const g = this.context;
    return !g.door10.inside && !g.ventilation.inside && !g.ventilation.changingFloor;
  }
}
