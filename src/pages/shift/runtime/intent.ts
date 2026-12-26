import { tunnelRisk } from '../tunnel';
import type { GuardPlan } from './guard';
import { ventHit } from '../ventilation';
import { ventCaption } from './action-arc';
import { fixtures, relay, type Game, type Item, type InteractionId, type Point, type RelayAction } from '../../../entities/shift';
import { isItem, sceneTarget, type Picking, type Press } from './tap';

export type Intent = {
  label: string;
  cursor?: Point;
  guard?: GuardPlan;
  walkOnly?: boolean;
  steps?: readonly Point[];
  target?: Item | '10' | 'card';
  blocked?: boolean;
};

export function previewTap(g: Game, view: Picking, press: Press, paused: boolean): Intent | undefined {
  if (!g.started || g.locked || g.door10.progress < 1 ||
      (g.passages.transit && !g.passages.waitingInside) || g.player.hidden || g.ventilation.changingFloor) return;
  if (g.ventilation.inside) {
    if (g.devices.cutting) return;
    const vent = ventHit(view.camera, g, press.p);
    if (typeof vent === 'string') return previewVent(g, vent, paused);
    if (vent) return { label: 'Идти', steps: g.player.planWalk(vent, paused) };
    return;
  }
  const target = sceneTarget(g, view, press, paused);
  if (target.scenery) return;
  if (target.guard) return { label: target.guard === 'watch' ? 'Дежурный · №10' : 'Патрульный · №09' };
  if (target.receiving) return previewItem(g, '10', paused);
  if (target.id) return previewItem(g, target.id, paused);
  if (target.cell) {
    const steps = g.player.planWalk(target.cell, paused);
    if (steps) {
      const exposed = g.passages.waitingInside && steps.some(p => tunnelRisk(g, p));
      return { label: exposed ? 'Путь на виду' : 'Идти', steps };
    }
    if (!g.routes.blockedByVault(target.cell)) return { label: 'Нет прохода', blocked: true };
  }
  return lockedDoor(g);
}

function lockedDoor(g: Game): Intent {
  return { label: g.vault.doorLocked ? '№09 заблокирована' : g.vault.hasCard ? '№09 закрыта' : 'Нужен №09',
    target: 'door', blocked: true };
}

export function previewVent(g: Game, id: RelayAction, paused: boolean): Intent {
  return { label: ventCaption(g, id), steps: g.player.planWalk(relay[id], paused) };
}

export function previewItem(g: Game, id: InteractionId | '10', paused: boolean): Intent | undefined {
  if (id === '10') {
    if (g.lift.ascending) return;
    if (g.transfer.needsPass) return { label: 'Нужен №10', target: '10', blocked: true };
    if (g.cargo.carried && !g.delivery) return { label: 'С кейсом нельзя', target: '10', blocked: true };
    return { label: g.door10.inside ? 'На склад' : 'В приёмку', target: '10', steps: g.player.planWalk(g.door10.landing, paused) };
  }
  if (!isItem(id)) {
    const panel = fixtures[id];
    const delay = panel.def.cooldown?.(g);
    if (delay) return { label: 'Ещё ' + Math.ceil(delay) + ' с', blocked: true };
    return { label: panel.def.label, steps: g.player.planWalk(panel.def.at(g), paused) };
  }
  if ((id === 'door' && !g.vault.canOperateVault) || (id === 'case' && g.cargo.behindDoor && !g.cargo.viaReader)) return lockedDoor(g);
  const plan = g.actions.planInteraction(id, paused);
  if (!plan) return { label: 'Недоступно', target: id, blocked: true };
  return { label: plan.id === 'cart' ? 'Толкнуть влево' : plan.label, target: plan.id, steps: plan.steps };
}
