import type {
  CargoView, DevicesCommands, EventsCommands, LaddersCommands, PassagesView, PlayerCommands,
  PlayerView, ReceivingDoorView, SecurityView, WarehousePropsView,
} from '../ports';
import { dist, same, fixed, relayDepth, relay, RelayAction, duct } from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly delivery: boolean;
  readonly watch?: object;
  readonly cargo: Pick<CargoView, 'carried'>;
  readonly devices: Pick<DevicesCommands, 'finishCut' | 'operate'>;
  readonly door10: Pick<ReceivingDoorView, 'inside' | 'progress'>;
  readonly events: Pick<EventsCommands, 'note'>;
  readonly ladders: Pick<LaddersCommands, 'exit'>;
  readonly passages: Pick<PassagesView, 'progress' | 'transit'>;
  readonly player: Pick<PlayerView, 'pos' | 'route'> & Pick<PlayerCommands, 'go'>;
  readonly props: Pick<WarehousePropsView, 'barrel'>;
  readonly security: Pick<SecurityView, 'circuit'>;
};

export class Ventilation extends SessionSystem<Dependencies> {
  ductKnown = false;
  get ductEnabled() {
    const g = this.context;
    return !!g.watch && !g.delivery;
  }
  discoverGrate() {
    const g = this.context;
    if (!this.ductEnabled || this.ductKnown || !g.door10.inside) return;
    // The RF panel is one step away but outside the recess behind the stock.
    if (Math.abs(g.player.pos.x - duct.bay.x) <= .5 && dist(g.player.pos, duct.bay) <= 1) {
      this.ductKnown = true;
      g.events.note('За ящиками решётка в вентиляцию');
    }
  }
  inside = false;
  order?: RelayAction;
  get changingFloor() {
    const g = this.context;
    return g.passages.transit?.id === 'service' || g.passages.transit?.id === 'duct';
  }
  // One continuous world-space height in both directions, including at the floor boundary.
  get descent() {
    const g = this.context;
    if (!this.changingFloor) return this.inside ? 1 : 0;
    return g.passages.transit?.up ? 1 - g.passages.progress : g.passages.progress;
  }
  get relayReveal() {
    return Math.min(1, this.descent * 3);
  }
  get ladderHeight() {
    const t = Math.min(1, Math.max(0, (this.descent - .1) / .84));
    // Ease into the first and last rungs without racing across the middle.
    return -relayDepth * t * (.52 + .48*t*(3 - 2*t));
  }
  private relayStop(action: RelayAction) {
    const g = this.context;
    return action === 'duct' && g.door10.inside ? duct.bay : relay[action];
  }
  operate(action: RelayAction, paused = false) {
    const g = this.context;
    if (action === 'duct' && (!this.ductEnabled || g.cargo.carried)) return;
    if (action === 'wires' && g.security.circuit !== 'armed') return;
    const returning = action === 'duct' && g.door10.inside && this.ductKnown;
    if ((!this.inside && !returning) || g.passages.transit || g.door10.progress < 1) return;
    if (!g.player.go(this.relayStop(action), paused)) return;
    // A concealed drum makes noise. Walking to that ladder alone is safe.
    if (action === 'exit' && g.props.barrel === fixed.service && !same(g.player.pos, relay.exit)) return;
    this.order = action;
  }
  private arrive() {
    const g = this.context;
    const order = this.order!;
    this.order = undefined;
    if (!same(g.player.pos, this.relayStop(order))) return;
    if (order === 'duct' || order === 'exit') g.ladders.exit(order);
    else g.devices.operate(order);
  }
  step() {
    const g = this.context;
    this.discoverGrate();
    if (!g.player.route.length && this.order) this.arrive();
    g.devices.finishCut();
  }

  cancelOrder() { this.order = undefined; }
  changeLevel(inside: boolean) {
    this.inside = inside;
    if (inside && this.ductEnabled) this.ductKnown = true;
  }

  restoreForForecast(source: this) {
    this.ductKnown = source.ductKnown;
    this.inside = source.inside;
    this.order = undefined;
  }
}
