import { walkPrefix } from '../walk';
import type {
  PassagesView, PlayerView, ReceivingDoorView, VaultView, VentilationView, WarehousePropsView,
  ZoneView,
} from '../ports';
import { bay as receivingLayout, findPath } from '../rooms';
import { Point, dist, clear, vault, same, fixed, ventilation, receivingFloor, path } from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly zone: Pick<ZoneView, 'receiving' | 'warehouse'>;
  readonly player: Pick<PlayerView, 'pos' | 'route'>;
  readonly passages: Pick<PassagesView, 'transit'>;
  readonly ventilation: Pick<VentilationView, 'inside'>;
  readonly door10: Pick<ReceivingDoorView, 'inside'>;
  readonly vault: Pick<VaultView, 'open'>;
  readonly props: Pick<WarehousePropsView, 'barrel' | 'cart'>;
};

export class PlayerRoutes extends SessionSystem<Dependencies> {
  clear(to: Point) {
    return clear(this.context, to);
  }

  blockedByVault(to: Point) {
    const g = this.context;
    return g.zone.warehouse && !g.vault.open && vault(to) !== vault(g.player.pos) &&
      (this.clear(to) || same(to, fixed.case));
  }

  // Complete only a step that actually started. A paused plan is still editable.
  prefix(append: false): Point[];
  prefix(append: boolean): readonly Point[];
  prefix(append: boolean) {
    const g = this.context;
    return walkPrefix(g.player.pos, g.player.route, append, !!g.passages.transit);
  }
  walkRoute(from: Point, to: Point, occupied?: Point) {
    const g = this.context;
    const blocked = (_: Point, p: Point) => !!occupied && dist(occupied, p) < .57;
    if (g.ventilation.inside) return ventilation.route(from, to, blocked);
    if (!g.door10.inside) return path(g, from, to, occupied);
    if (!g.zone.receiving) return findPath(from, to, (a, p) => receivingFloor(p) && !blocked(a, p));
    return receivingLayout.route(from, to, blocked);
  }
}
