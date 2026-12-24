import type {
  ReceivingDoorCommands, SecurityCommands, StationCommands, TheftCommands, VentilationCommands,
} from '../ports';
import { SessionSystem } from './mission-system';

// Ordering another item can keep an in-progress cabinet pickup until a new
// route is committed. A floor tap or a stop cancels that pickup immediately.
type Dependencies = {
  readonly bay: Pick<StationCommands, 'cancelOrder' | 'cancelPickupAndOrder'>;
  readonly ventilation: Pick<VentilationCommands, 'cancelOrder'>;
  readonly door10: Pick<ReceivingDoorCommands, 'cancelCrossing'>;
  readonly theft: Pick<TheftCommands, 'cancel'>;
  readonly security: Pick<SecurityCommands, 'clearEntryHint'>;
};

export class PendingOrders extends SessionSystem<Dependencies> {
  cancelOtherOrders() {
    this.context.bay.cancelOrder();
    this.context.ventilation.cancelOrder();
    this.context.door10.cancelCrossing();
  }

  cancelRoom() {
    this.context.bay.cancelPickupAndOrder();
    this.context.door10.cancelCrossing();
  }

  cancelTasks() {
    this.context.theft.cancel();
    this.context.ventilation.cancelOrder();
  }

  clearEntryHint() {
    this.context.security.clearEntryHint();
  }
}
