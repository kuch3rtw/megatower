import {
  cardMount, dist, duct, items, machines, machineIds, names, spareCard,
  type Game, type Item, type Machine, type Point,
} from './game';

export type InteractionId = Item | Machine | 'cabinet' | 'duct';
type Mount = { p: Point; height: number; radius: number };
type Definition = {
  label: string;
  at: (g: Game) => Point;
  mount?: Mount;
  spent?: (g: Game) => boolean;
  cooldown?: (g: Game) => number;
  execute: (g: Game, paused: boolean, direction: -1 | 0 | 1) => void;
};

export function ordered(g: Game) {
  return g.cabinet.collecting ? 'cabinet' : g.machineOrder ?? g.queued?.id ?? g.focus;
}

export function previewAllowed(g: Game) {
  return g.started && !g.outcome && !g.hidden && !g.transit && !g.cloakLeft &&
    !g.danger && !g.watch?.visible && g.doorProgress === 1;
}

// A fixture has a walk target and optionally a separate physical control.
// All attempt-specific state belongs to Game, never to these shared definitions.
export class Interactive {
  constructor(readonly id: InteractionId, readonly def: Definition) {}

  ready(g: Game) {
    return !this.def.spent?.(g) && !this.def.cooldown?.(g);
  }

  activate(g: Game, paused = false, direction: -1 | 0 | 1 = 0) {
    this.def.execute(g, paused, direction);
  }

  previewDistance(g: Game) {
    if (!this.ready(g) || (this.id === 'cart' && g.cartMoved) || this.id === 'barrel' || this.id === 'service' ||
        (this.id === 'case' && !g.canPickUp) || (this.id === 'lift' && !g.cargo) ||
        (this.id === 'radio' && g.radioAt)) return Infinity;
    return dist(g.pos, this.def.at(g));
  }

  light(g: Game, cue: number, selected = ordered(g), guided = false, p = this.def.at(g)) {
    if (!this.ready(g) || (this.id === 'cart' && g.cartMoved && selected !== 'cart')) return;
    const objective = g.cargo ? !g.alarm && this.id === 'lift' : this.id === 'case' && g.canPickUp;
    const focus = selected === this.id;
    const near = this.id !== 'lift' && previewAllowed(g) && (g.inReceiving || g.trail.length > 1);
    const t = near ? Math.min(1, Math.max(0, (2.3 - dist(g.pos, p)) / 1.2)) : 0;
    const spill = (selected || guided ? .18 : .58) * t * t * (3 - 2 * t);
    const power = focus ? .86 : objective ? .7 : g.optic ? .65 : spill;
    if (!power) return;
    const pulse = Math.min(1, .66 + .31 * cue + .12 * Math.sin(g.time * 3 + p.x + p.y));
    const warm = objective || (guided && focus && this.id === 'door');
    return { alpha: power * pulse, tint: warm ? '#ffac34' : '#27ffdc', core: warm ? '#ffdea2' : '#cdfffa' };
  }
}

function makeItem(id: Item) {
  return new Interactive(id, {
    label: names[id], at: g => g.at(id),
    execute: (g, paused, direction) => g.interact(id, paused, direction),
  });
}

function makePanel(id: Machine) {
  const m = machines[id];
  return new Interactive(id, {
    label: m.label, at: () => m.at, mount: { p: m.panel, height: m.height, radius: 58 },
    spent: g => g.spent(id), cooldown: g => g.machineDelay(id),
    execute: (g, paused) => g.operate(id, paused),
  });
}

const cabinet = new Interactive('cabinet', {
  label: 'Короб №09', at: () => spareCard, mount: { ...cardMount, radius: 66 },
  spent: g => g.hasCard || g.cabinet.empty,
  execute: (g, paused) => g.collectSpare(paused),
});
const grate = new Interactive('duct', {
  label: 'В вентиляцию', at: () => duct.bay, mount: { p: duct.bay, height: .2, radius: 61 },
  spent: g => !g.ductKnown,
  execute: (g, paused) => g.operateRelay('duct', paused),
});
const hall = items.map(makeItem);
const panels = [...machineIds.map(makePanel), cabinet, grate];
export const fixtures = Object.fromEntries([...hall, ...panels].map(f => [f.id, f])) as Record<InteractionId, Interactive>;
const bay = [...panels, fixtures.rail, fixtures.case];

export function nearby(g: Game) {
  if (!previewAllowed(g) || (!g.inReceiving && g.trail.length < 2)) return;
  let best = 2.28, closest: Interactive | undefined;
  for (const f of g.inReceiving ? bay : hall) {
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
export function hitPanel(g: Game, p: Point, screen: (p: Point, z: number) => Point, scale: number) {
  if (!g.inReceiving || !g.watch || g.transit || g.doorProgress !== 1) return;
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
