import { arcLayout, guardHint, paintArc } from './arc-display';
import { isItem } from './tap';
import { consequence } from './consequence';
import { guardFor, guardName, guardPlan } from './guard';
import { ventPin, ventScreen } from '../ventilation';
import { fixtures, fixed, pt, relay, same, type Game, type Point, type RelayAction } from '../../../entities/shift';
import { element, visible } from './dom';
import type { ShiftSession, Sync, View, ActionChoice } from './session';

type State = Pick<ShiftSession, 'game' | 'paused' | 'aim' | 'choice' | 'inspection' | 'inspectPass'>;

function current(g: Game, choice: ActionChoice) {
  if (g.locked || g.door10.progress < 1 || (g.passages.transit && !g.passages.waitingInside) || g.devices.cutting) return false;
  if (choice.room === 'guard') {
    const guard = guardFor(g, choice.id);
    return !!guard && guard.inside === choice.inside && guard.inside === g.door10.inside &&
      !g.ventilation.inside && !guard.crossing && !guard.pursuit?.crossing;
  }
  if (choice.room === 'vent') return g.ventilation.inside;
  if (g.ventilation.inside || g.door10.inside !== (choice.room === 'bay')) return false;
  const { id, position } = choice;
  if (id === '10') return same(position, g.door10.landing);
  if (id === 'case' && !g.cargo.canPickUp) return false;
  if (id === 'barrel' && !g.props.canShiftBarrel) return false;
  if (id === 'service' && !g.props.canService) return false;
  return !fixtures[id].def.spent?.(g) && same(position, fixtures[id].def.at(g));
}

const ventNames: Record<RelayAction, string> = {
  exit: 'Лестница 09', duct: 'Лестница 10', monitor: 'Монитор',
  tools: 'Ящик с инструментами', valve: 'Вентиль', wires: 'Кабель К-17',
};

export function arcTitle(choice: ActionChoice) {
  if (choice.room === 'guard') return guardName(choice.id);
  if (choice.room === 'vent') return ventNames[choice.id];
  switch (choice.id) {
    case '10': return 'Дверь №10 · Приёмка';
    case 'door': return 'Дверь №09 · Хранилище';
    case 'duct': return 'Решётка вентиляции';
    case 'belt': return 'Конвейер';
    case 'purge': return 'Пульт продувки';
    default: return fixtures[choice.id].def.label;
  }
}

export function ventCaption(g: Game, id: RelayAction) {
  switch (id) {
    case 'exit':
      if (g.props.barrel !== fixed.service) return 'На склад';
      return same(g.player.pos, relay.exit) ? 'Сдвинуть' : 'К лестнице';
    case 'duct': return 'В приёмку';
    case 'monitor': return g.devices.monitorOn ? 'Включён' : 'Включить';
    case 'tools': return g.devices.toolsEmpty ? 'Пусто' : 'Обыскать';
    case 'valve': return g.devices.steamPrimed ? 'Отменить' : 'Подать пар';
    case 'wires': return g.security.circuit === 'armed' ? 'Перерезать' : 'Отключено';
  }
}

function caption(g: Game, choice: ActionChoice) {
  if (choice.room === 'guard') return choice.plan?.meeting ? 'Перехватить' :
    choice.plan?.approach ? 'Подкрасться' : 'Украсть';
  if (choice.room === 'vent') return ventCaption(g, choice.id);
  const { id } = choice;
  switch (id) {
    case '10': return g.door10.inside ? 'На склад' : 'В приёмку';
    case 'purge': return 'Подать пар';
    case 'belt': return 'Отгрузить';
    case 'relay': return 'Отключить';
    case 'cache': return 'Обыскать';
    case 'cabinet': return 'Взять №09';
    case 'duct': return 'Спуститься';
    case 'door': return g.vault.open ? 'Закрыть' : 'Открыть';
    case 'computer': return g.security.canDiagnose ? 'Диагностика' : 'Накладная';
    case 'lift': return g.cargo.carried ? 'Уехать' : 'Позвонить';
    case 'case': return g.cargo.acrossRail && !g.player.route.length ? 'Прыгнуть' : 'Забрать';
    case 'barrel': return 'Сдвинуть';
    case 'light': return g.props.power ? 'Погасить' : 'Включить';
    case 'radio': return g.props.radioAt ? 'Отменить' : 'Завести';
    case 'tunnel': return g.passages.waitingInside ? 'Выйти' : 'Проползти';
    case 'rail': return g.cargo.carried ? 'Перебросить' : 'Прыгнуть';
    default: return g.actions.label(id);
  }
}

export function arcActions(g: Game, choice: ActionChoice, paused: boolean) {
  const { cell, id } = choice;
  const plan = choice.room === 'guard' ? choice.plan : undefined;
  let effect = consequence(g, choice, paused);
  if (effect && !effect.blocked && !effect.move) {
    const reachable = choice.room === 'vent' ? g.player.planWalk(cell, paused)
      : choice.room !== 'guard' && choice.id !== '10' && isItem(choice.id) ? g.actions.planInteraction(choice.id, paused) : true;
    if (!reachable) effect = { ...effect, blocked: true, warning: true, noise: false, detail: 'Нет подхода' };
  }
  if (g.passages.waitingInside && id === 'tunnel' && !g.passages.exitFor(fixed.tunnel,'tunnel') && effect)
    effect = { ...effect, warning:true, blocked:true, detail:'Оба выхода заняты охраной' };
  const use = choice.room === 'guard'
    ? !!plan && !plan.inspect && !plan.disabled && !!(plan.steal || plan.meeting)
    : !!effect && !effect.blocked;
  const hide = id === 'tunnel' && !g.passages.waitingInside && use;
  const walkSteps = id === 'tunnel'
    ? (hide ? g.actions.planInteraction('tunnel', paused)?.steps : undefined)
    : plan ? plan.walkSteps : g.player.planWalk(cell, paused);
  const walk = !!walkSteps?.length && !(g.passages.waitingInside && g.passages.blocked(walkSteps[0])) && !(id === 'case' && g.cargo.behindDoor);
  const steps = plan && use && choice.preview !== 'walk' ? plan.steps : walk ? walkSteps : undefined;
  return { effect, use, walk, steps, hide };
}

export function updateActionArc(state: State, { camera, screen, itemPin }: View) {
  const { game: g, choice, paused, aim } = state;
  if (!g.started && state.inspection) {
    const { cell, offset, title, detail, hero, guard } = state.inspection;
    const base = screen(cell);
    const p = pt(base.x + offset.x * camera.s, base.y + offset.y * camera.s);
    const focus = state.inspectPass === '10' ? '10' : g.player.focus;
    const target = guard ? screen(guardFor(g, guard)!.pos, 1.15)
      : hero ? screen(g.player.pos, 1.15 + g.lift.platformHeight)
      : focus ? itemPin(g, focus, p) : p;
    const layout = arcLayout(target, camera.frame, false, true, Math.min(55, 129 * camera.s));
    const arc = element('action-arc');
    arc.classList.remove('warning', 'noisy');
    paintArc(layout, target, title, detail, false, false, !!guard || hero, camera.s);
    return { ...layout, steps: undefined };
  }
  if (!choice || aim || !current(g, choice)) {
    state.choice = undefined;
    visible('action-arc', false);
    return;
  }
  const { cell, offset } = choice;
  if (choice.room === 'guard' && (!choice.preview || !choice.plan))
    choice.plan = guardPlan(g, choice.id, cell, paused);
  const plan = choice.room === 'guard' ? choice.plan : undefined;
  const base = choice.room === 'vent' ? ventScreen(screen, cell) : screen(cell);
  const p = pt(base.x + offset.x * camera.s, base.y + offset.y * camera.s);
  const { effect, use, walk, steps, hide } = arcActions(g, choice, paused);
  const cardOnly = !walk && !use;
  const target = plan ? screen(guardFor(g, plan.id)!.pos, 1.15)
    : choice.room === 'vent' ? ventPin(camera, choice.id)
    : choice.room === 'guard' ? p : itemPin(g, choice.id, p);
  // The reticle follows a walking guard, but the controls stay at the original tap.
  const anchor = plan ? screen(choice.position, 1.15) : target;
  const layout = arcLayout(anchor, camera.arcFrame, walk && use, cardOnly, Math.min(55, (plan ? 129 : 80) * camera.s));
  if (hide && walk) layout.x = Math.max(camera.arcFrame.x+138,Math.min(layout.x,camera.arcFrame.x+camera.arcFrame.width-138));
  if (plan?.forecast && !layout.below) {
    const post = screen(plan.forecast.stop.p);
    const silhouette = Math.min(1.35, Math.max(.8, camera.s * 4)) * 58;
    layout.y = Math.max(camera.frame.y + 4, Math.min(layout.y, post.y - silhouette - 165));
  }
  const arc = element('action-arc');
  choice.effect = choice.preview === 'walk' ? undefined : effect;
  arc.classList.toggle('noisy', !!choice.effect?.noise);
  arc.classList.toggle('warning', !!choice.effect?.warning || !!(plan?.danger.length && !plan.near && !plan.inspect));
  const name = arcTitle(choice) + (plan ? ' · ' + (plan.id === 'watch' ? '№10' : '№09') : '');
  const hint = choice.preview === 'walk' ? plan ? 'Без ожидания и кражи' : 'Только подойти'
    : choice.room === 'guard' && plan ? guardHint(g, plan) : choice.effect?.detail;
  paintArc(layout, target, name, hint || caption(g, choice), walk, use, !!plan, camera.s, hide);
  const label = element('arc-label');
  const text = use ? caption(g, choice) : '';
  if (label.textContent !== text) label.textContent = text;
  return { ...layout, steps, target };
}

export function bindActionArc(state: State, sync: Sync, finish: () => void, signal: AbortSignal) {
  function dismiss() {
    if (state.inspection) {
      state.inspection = state.inspectPass = undefined;
      state.game.player.select(undefined);
      const detail = element('detail');
      detail.className = 'advice';
      detail.textContent = 'Коснись предмета на складе, чтобы узнать, как он работает.';
    } else if (!state.choice) return;
    state.choice = undefined;
    sync();
  }
  document.addEventListener('keydown', e => {
    if ((state.choice || state.inspection) && e.key === 'Escape') dismiss();
  }, { signal });
  document.addEventListener('pointerdown', e => {
    if (state.choice && e.target instanceof Element && !e.target.closest('#action-arc,canvas')) dismiss();
  }, { signal, capture: true });
  element('arc-dismiss').addEventListener('click', dismiss, { signal });
  for (const action of ['walk', 'hide', 'use'] as const) {
    const button = element('arc-' + action);
    function preview(active: boolean) {
      if (!state.choice) return;
      state.choice.preview = active ? action : undefined;
      sync();
    }
    button.addEventListener('pointerdown', () => preview(true), { signal });
    button.addEventListener('pointercancel', () => preview(false), { signal });
    button.addEventListener('pointerleave', () => preview(false), { signal });
    button.addEventListener('click', () => {
      const { game: g, choice, paused, aim } = state;
      if (!choice || button.hidden) return;
      state.choice = undefined;
      if (!aim && current(g, choice)) {
        if (choice.room === 'guard') {
          const plan = choice.plan ?? guardPlan(g, choice.id, choice.cell, paused);
          if (action === 'walk') {
            if (plan.walk) g.player.walk(plan.walk, paused);
          } else if (plan.meeting && !plan.disabled) g.theft.intercept(plan.meeting, paused);
          else if (plan.steal && !plan.disabled) g.theft.approachPass(choice.id, plan.steal, paused);
        } else if (action === 'hide' && choice.id === 'tunnel') g.actions.hideInTunnel(paused);
        else if (action === 'walk') {
          const cell = choice.id === 'tunnel' && !g.passages.waitingInside
            ? g.actions.planInteraction('tunnel',paused)?.steps.at(-1) : choice.cell;
          if (cell) g.player.walk(cell, paused);
        }
        else if (choice.room === 'vent') g.ventilation.operate(choice.id, paused);
        else if (choice.id === '10') g.transfer.approach(paused);
        else fixtures[choice.id].activate(g, paused);
        if (g.outcome) finish();
      }
      sync();
    }, { signal });
  }
}
