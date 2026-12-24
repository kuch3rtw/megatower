import type {
  ActionsCommands, CargoView, EquipmentView, PassagesView, PlayerView, ReceivingDoorView,
  SecurityView, StationCommands, StationView, TargetsView, VaultView, VentilationCommands,
  VentilationView, VisionView, WarehousePropsView,
} from './ports';
import {
  cardMount, dist, duct, items, machines, machineIds, names, spareCard,
  type Item, type Machine, type Point,
  type Outcome,
} from './world';

type InteractionContext = {
  readonly actions: Pick<ActionsCommands, 'interact'>;
  readonly bay: Pick<StationView, 'cabinet' | 'machineDelay' | 'order' | 'spent'> &
    Pick<StationCommands, 'collectSpare' | 'operate'>;
  readonly cargo: Pick<CargoView, 'canPickUp' | 'carried'>;
  readonly door10: Pick<ReceivingDoorView, 'inside' | 'progress'>;
  readonly equipment: Pick<EquipmentView, 'cloakLeft' | 'optic'>;
  readonly outcome: Outcome;
  readonly passages: Pick<PassagesView, 'transit'>;
  readonly player: Pick<PlayerView, 'focus' | 'hidden' | 'pos' | 'queued' | 'trail'>;
  readonly props: Pick<WarehousePropsView, 'cartMoved' | 'radioAt'>;
  readonly security: Pick<SecurityView, 'alarm'>;
  readonly started: boolean;
  readonly targets: Pick<TargetsView, 'at'>;
  readonly time: number;
  readonly vault: Pick<VaultView, 'hasCard'>;
  readonly ventilation: Pick<VentilationView, 'ductKnown'> & Pick<VentilationCommands, 'operate'>;
  readonly vision: Pick<VisionView, 'danger'>;
  readonly watch?: { readonly visible: boolean };
};

export type InteractionId = Item | Machine | 'cabinet' | 'duct';
type Mount = { p: Point; height: number; radius: number };
type Definition = {
  label: string;
  at: (g: InteractionContext) => Point;
  mount?: Mount;
  spent?: (g: InteractionContext) => boolean;
  cooldown?: (g: InteractionContext) => number;
};

export function ordered(g: InteractionContext) {
  return g.bay.cabinet.collecting ? 'cabinet' : g.bay.order ?? g.player.queued?.id ?? g.player.focus;
}

export function previewAllowed(g: InteractionContext) {
  return g.started && !g.outcome && !g.player.hidden && !g.passages.transit && !g.equipment.cloakLeft &&
    !g.vision.danger && !g.watch?.visible && g.door10.progress === 1;
}

// A fixture has a walk target and optionally a separate physical control.
// All attempt-specific state belongs to the session, never to these shared definitions.
export abstract class Interactive {
  constructor(readonly id: InteractionId, readonly def: Definition) {}

  ready(g: InteractionContext) {
    return !this.def.spent?.(g) && !this.def.cooldown?.(g);
  }

  activate(g: InteractionContext, paused = false, direction: -1 | 0 | 1 = 0) {
    this.execute(g, paused, direction);
  }

  protected abstract execute(g: InteractionContext, paused: boolean, direction: -1 | 0 | 1): void;

  previewDistance(g: InteractionContext) {
    if (!this.ready(g) || (this.id === 'cart' && g.props.cartMoved) || this.id === 'barrel' || this.id === 'service' ||
        (this.id === 'case' && !g.cargo.canPickUp) || (this.id === 'lift' && !g.cargo.carried) ||
        (this.id === 'radio' && g.props.radioAt)) return Infinity;
    return dist(g.player.pos, this.def.at(g));
  }

  light(g: InteractionContext, cue: number, selected = ordered(g), guided = false, p = this.def.at(g)) {
    if (!this.ready(g) || (this.id === 'cart' && g.props.cartMoved && selected !== 'cart')) return;
    const objective = g.cargo.carried ? !g.security.alarm && this.id === 'lift' : this.id === 'case' && g.cargo.canPickUp;
    const focus = selected === this.id;
    const near = this.id !== 'lift' && previewAllowed(g) && (g.door10.inside || g.player.trail.length > 1);
    const t = near ? Math.min(1, Math.max(0, (2.3 - dist(g.player.pos, p)) / 1.2)) : 0;
    const spill = (selected || guided ? .18 : .58) * t * t * (3 - 2 * t);
    const power = focus ? .86 : objective ? .7 : g.equipment.optic ? .65 : spill;
    if (!power) return;
    const pulse = Math.min(1, .66 + .31 * cue + .12 * Math.sin(g.time * 3 + p.x + p.y));
    const warm = objective || (guided && focus && this.id === 'door');
    return { alpha: power * pulse, tint: warm ? '#ffac34' : '#27ffdc', core: warm ? '#ffdea2' : '#cdfffa' };
  }
}

class WarehouseItem extends Interactive {
  constructor(private readonly item: Item) {
    super(item, { label: names[item], at: g => g.targets.at(item) });
  }
  protected execute(g: InteractionContext, paused: boolean, direction: -1 | 0 | 1) {
    g.actions.interact(this.item, paused, direction);
  }
}

class Panel extends Interactive {
  constructor(id: InteractionId, definition: Definition & { mount: Mount },
    private readonly operate: (g: InteractionContext, paused: boolean) => void) {
    super(id, definition);
  }
  protected execute(g: InteractionContext, paused: boolean) {
    this.operate(g, paused);
  }
}

function makePanel(id: Machine) {
  const m = machines[id];
  return new Panel(id, {
    label: m.label, at: () => m.at, mount: { p: m.panel, height: m.height, radius: 58 },
    spent: g => g.bay.spent(id), cooldown: g => g.bay.machineDelay(id),
  }, (g, paused) => g.bay.operate(id, paused));
}

const cabinet = new Panel('cabinet', {
  label: 'Короб №09', at: () => spareCard, mount: { ...cardMount, radius: 66 },
  spent: g => g.vault.hasCard || g.bay.cabinet.empty,
}, (g, paused) => g.bay.collectSpare(paused));
const grate = new Panel('duct', {
  label: 'В вентиляцию', at: () => duct.bay, mount: { p: duct.bay, height: .2, radius: 61 },
  spent: g => !g.ventilation.ductKnown,
}, (g, paused) => g.ventilation.operate('duct', paused));
const hall = items.map(id => new WarehouseItem(id));
const panels = [...machineIds.map(makePanel), cabinet, grate];
export const fixtures = Object.fromEntries<Interactive>([...hall, ...panels].map(f => [f.id, f])) as Record<InteractionId, Interactive>;
const bay = [...panels, fixtures.rail, fixtures.case];

export function nearby(g: InteractionContext) {
  if (!previewAllowed(g) || (!g.door10.inside && g.player.trail.length < 2)) return;
  let best = 2.28, closest: Interactive | undefined;
  for (const f of g.door10.inside ? bay : hall) {
    if (f.def.mount && !g.watch) continue;
    const d = f.previewDistance(g);
    if (d < best) {
      best = d;
      closest = f;
    }
  }
  return closest;
}

// Controls can overlap at phone scale. Use the closest visible centre,
// including during cooldown so the player can still read the remaining time.
export function hitPanel(g: InteractionContext, p: Point, screen: (p: Point, z: number) => Point, scale: number) {
  if (!g.door10.inside || !g.watch || g.passages.transit || g.door10.progress !== 1) return;
  let best = Infinity, hit: Interactive | undefined;
  for (const f of panels) {
    if (f.def.spent?.(g)) continue;
    const m = f.def.mount!;
    const d = dist(p, screen(m.p, m.height));
    if (d <= Math.max(15, m.radius * scale) && d < best) {
      best = d;
      hit = f;
    }
  }
  return hit;
}
