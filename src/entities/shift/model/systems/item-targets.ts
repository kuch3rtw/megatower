import type {
  CargoView, PassagesView, PlayerView, ReceivingDoorView, VaultView, WarehousePropsView, ZoneView,
} from '../ports';
import { hall } from '../rooms';
import {
  dist, same, Item, items, fixed, receivingRail, receivingStep, barrelStop, otherSide, wall,
} from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly zone: Pick<ZoneView, 'receiving' | 'warehouse'>;
  readonly cargo: Pick<CargoView, 'canPickUp' | 'carried' | 'position'>;
  readonly door10: Pick<ReceivingDoorView, 'inside'>;
  readonly vault: Pick<VaultView, 'doorLocked' | 'open'>;
  readonly passages: Pick<PassagesView, 'exit'>;
  readonly player: Pick<PlayerView, 'pos'>;
  readonly props: Pick<WarehousePropsView, 'barrel' | 'canService' | 'canShiftBarrel' | 'cart'>;
};

export class ItemTargets extends SessionSystem<Dependencies> {
  canInteract(id: Item) {
    return this.context.zone.warehouse || (this.context.zone.receiving && (id === 'rail' || id === 'case'));
  }
  at(id: Item) {
    const g = this.context;
    if (id === 'case') return g.cargo.position;
    if (id === 'rail' && g.door10.inside) return receivingRail;
    if (id === 'barrel') return g.props.barrel;
    return id === 'cart' ? g.props.cart : fixed[id];
  }
  near(id: Item, p = this.context.player.pos) {
    const g = this.context;
    if (!this.canInteract(id)) return false;
    if (g.door10.inside) {
      if (id === 'rail') return !!g.passages.exit('rail', p);
      const q = this.at('case');
      return g.cargo.canPickUp && dist(p, q) <= 1.01 && receivingStep(p, q);
    }
    if (id === 'barrel') return g.props.canShiftBarrel && !same(p, barrelStop) && dist(p, g.props.barrel) === 1;
    if (id === 'service') return g.props.canService && same(p, fixed.service);
    if (id === 'case') {
      const q = this.at(id);
      return g.cargo.canPickUp && dist(p, q) <= 1.01 && !wall(g, p, q) && !hall.crossesRail(p, q);
    }
    if (id === 'tunnel' || id === 'rail') return !!otherSide(id, p);
    if (id === 'lift') return Math.abs(p.x - fixed.lift.x) <= 1 && Math.abs(p.y - fixed.lift.y) <= 1;
    if (id === 'door') return !g.vault.doorLocked && p.x === 2 && (p.y === 2 || p.y === 3);
    return dist(p, this.at(id)) <= 1.01;
  }
  // No automatic prompt for the barrel. The scuffs are the only clue.
  get available() {
    const g = this.context;
    return items.filter((id) => id !== 'barrel' && (id !== 'lift' || g.cargo.carried) && !(id === 'case' && g.cargo.carried) && this.near(id));
  }
}
