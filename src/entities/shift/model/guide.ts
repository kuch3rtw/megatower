import type {
  CargoView, EquipmentView, EventsView, LiftView, PassagesView, PlayerView, SecurityView,
  TargetsView, VaultView, VisionView, WarehousePropsView, ZoneView,
} from './ports';
import { type Outcome, dist, names } from './world';

type GuideState = {
  readonly cargo: Pick<CargoView, 'behindDoor' | 'parcel'>;
  readonly equipment: Pick<EquipmentView, 'cloakLeft' | 'optic'>;
  readonly events: Pick<EventsView, 'msg' | 'until' | 'used'>;
  readonly lift: Pick<LiftView, 'arrival'>;
  readonly outcome: Outcome;
  readonly passages: Pick<PassagesView, 'transit'>;
  readonly player: Pick<PlayerView, 'focus' | 'hidden' | 'pos' | 'queued' | 'route' | 'trail'>;
  readonly props: Pick<WarehousePropsView, 'cartMoved' | 'power'>;
  readonly security: Pick<SecurityView, 'entryHintUntil'>;
  readonly started: boolean;
  readonly targets: Pick<TargetsView, 'at' | 'available'>;
  readonly time: number;
  readonly vault: Pick<VaultView, 'doorLocked' | 'open'>;
  readonly vision: Pick<VisionView, 'danger' | 'sees'>;
  readonly zone: Pick<ZoneView, 'warehouse'>;
};

export type Hint = 'step' | 'door' | 'locker' | 'light' | 'cart';

// Waiting at the lift never reveals the map. Only a new stop near an
// unfamiliar object can trigger an unsolicited hint, once per attempt.
export class Guide {
  private stop = 0;
  private active?: Hint;
  private shown = new Set<Hint>();
  constructor(private known: ReadonlySet<string> = new Set()) {}
  update(g: GuideState, enabled: boolean): Hint | undefined {
    if (
      !enabled ||
      !g.started ||
      g.outcome ||
      g.vision.danger ||
      g.equipment.cloakLeft ||
      g.player.hidden ||
      !g.zone.warehouse ||
      g.passages.transit ||
      g.player.route.length ||
      g.equipment.optic ||
      g.player.queued
    ) {
      this.stop = g.time;
      this.active = undefined;
      return;
    }
    if (!g.vault.open && !g.vault.doorLocked && (g.security.entryHintUntil > g.time || (g.player.focus === 'case' && g.cargo.behindDoor)))
      return 'door';
    if (g.player.focus || g.cargo.parcel.kind !== 'home' || g.vault.open) return;
    if (g.player.trail.length === 1) {
      if (g.lift.arrival === 1 && !g.events.used.size && !g.vision.sees(floorExample)) return 'step';
      return;
    }
    const age = g.time - this.stop;
    if (age < 1.1 || age > 4.5 || (g.time < g.events.until && g.events.msg)) return;
    if (!this.active) {
      // Only explain what the player stopped by. An already familiar
      // object isn't a reason to point at a different one further away.
      let nearest: Exclude<Hint, 'step'> | undefined;
      let distance = 2.25;
      for (const id of ['locker', 'light', 'door', 'cart'] as const) {
        const d = dist(g.player.pos, g.targets.at(id));
        if (id === 'cart' && (g.props.cartMoved || g.player.pos.y < 6 || g.targets.available.length > 0)) continue;
        if (
          d > distance ||
          (id === 'light' && !g.props.power) ||
          (id === 'door' && (g.vault.doorLocked || !g.cargo.behindDoor))
        )
          continue;
        distance = d;
        nearest = id;
      }
      if (!nearest || this.shown.has(nearest) || this.known.has(names[nearest]) || g.events.used.has(names[nearest]))
        return;
      this.active = nearest;
      this.shown.add(nearest);
    }
    return this.active;
  }
}
export const floorExample = { x: 3, y: 7 };
