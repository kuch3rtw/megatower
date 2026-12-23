import { dist, names, type Game } from './game';

export type Hint = 'step' | 'door' | 'locker' | 'light' | 'cart';

// Waiting at the lift never reveals the map. Only a new stop near an
// unfamiliar object can trigger an unsolicited hint, once per attempt.
export class Guide {
  private stop = 0;
  private active?: Hint;
  private shown = new Set<Hint>();
  constructor(private known: ReadonlySet<string> = new Set()) {}
  update(g: Game, enabled: boolean): Hint | undefined {
    if (
      !enabled ||
      !g.started ||
      g.outcome ||
      g.danger ||
      g.cloakLeft ||
      g.hidden ||
      !g.warehouseControls ||
      g.transit ||
      g.route.length ||
      g.optic ||
      g.queued
    ) {
      this.stop = g.time;
      this.active = undefined;
      return;
    }
    if (!g.open && !g.doorLocked && (g.entryHintUntil > g.time || (g.focus === 'case' && g.caseBehindDoor)))
      return 'door';
    if (g.focus || g.parcel.kind !== 'home' || g.open) return;
    if (g.trail.length === 1) {
      if (g.arrival === 1 && !g.used.size && !g.sees(floorExample)) return 'step';
      return;
    }
    const age = g.time - this.stop;
    if (age < 1.1 || age > 4.5 || (g.time < g.until && g.msg)) return;
    if (!this.active) {
      // Only explain what the player stopped by. An already familiar
      // object isn't a reason to point at a different one further away.
      let nearest: Exclude<Hint, 'step'> | undefined;
      let distance = 2.25;
      for (const id of ['locker', 'light', 'door', 'cart'] as const) {
        const d = dist(g.pos, g.at(id));
        if (id === 'cart' && (g.cartMoved || g.pos.y < 6 || g.available.length > 0)) continue;
        if (
          d > distance ||
          (id === 'light' && !g.power) ||
          (id === 'door' && (g.doorLocked || !g.caseBehindDoor))
        )
          continue;
        distance = d;
        nearest = id;
      }
      if (!nearest || this.shown.has(nearest) || this.known.has(names[nearest]) || g.used.has(names[nearest]))
        return;
      this.active = nearest;
      this.shown.add(nearest);
    }
    return this.active;
  }
}
export const floorExample = { x: 3, y: 7 };
