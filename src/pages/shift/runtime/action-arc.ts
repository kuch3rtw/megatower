import { consequence } from './consequence';
import { guardFor, guardName, guardPlan } from './guard';
import { ventScreen } from '../ventilation';
import { fixtures, fixed, pt, relay, same, type Game, type Point, type RelayAction } from '../../../entities/shift';
import { element, visible } from './dom';
import type { ShiftSession, Sync, View, ActionChoice } from './session';

type State = Pick<ShiftSession, 'game' | 'paused' | 'aim' | 'choice'>;

function current(g: Game, choice: ActionChoice) {
  if (g.locked || g.door10.progress < 1 || g.passages.transit || g.player.hidden || g.devices.cutting) return false;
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
  if (choice.room === 'guard') return choice.plan?.inspect ? choice.inspect ? 'Готово' : 'Осмотреть' :
    choice.plan?.disabled ? 'Недоступно' : choice.plan?.meeting ? 'Перехватить' :
    choice.plan?.approach ? 'Подкрасться' : 'Украсть';
  if (choice.room === 'vent') return ventCaption(g, choice.id);
  const { id } = choice;
  switch (id) {
    case '10': return g.transfer.needsPass ? 'Проверить' : g.door10.inside ? 'На склад' : 'В приёмку';
    case 'purge': return 'Подать пар';
    case 'belt': return 'Отгрузить';
    case 'relay': return 'Отключить';
    case 'cache': return 'Обыскать';
    case 'cabinet': return 'Взять №09';
    case 'duct': return 'Спуститься';
    case 'door': return g.vault.open ? 'Закрыть' : g.vault.canScanCard ? 'Открыть' : 'Проверить';
    case 'computer': return g.security.canDiagnose ? 'Диагностика' : 'Накладная';
    case 'lift': return g.cargo.carried ? 'Уехать' : 'Позвонить';
    case 'case': return g.cargo.behindDoor ? 'Проверить' : 'Забрать';
    case 'barrel': return 'Сдвинуть';
    case 'light': return g.props.power ? 'Погасить' : 'Включить';
    case 'radio': return g.props.radioAt ? 'Отменить' : 'Завести';
    case 'tunnel': return g.cargo.carried ? 'Протолкнуть' : 'Проползти';
    case 'rail': return g.cargo.carried ? 'Перебросить' : 'Прыгнуть';
    default: return g.actions.label(id);
  }
}

// Coordinates are CSS pixels. Flip the arc vertically instead of moving it over the tap.
export function arcLayout(p: Point, frame: View['camera']['frame'], walk: boolean) {
  const half = walk ? 116 : 88;
  const x = Math.max(frame.x + half, Math.min(frame.x + frame.width - half, p.x));
  const below = p.y - frame.y < (walk ? 125 : 139) && frame.y + frame.height - p.y > p.y - frame.y;
  const y = Math.max(frame.y, Math.min(frame.y + frame.height - 116, p.y + (below ? 18 : -134)));
  return { x, y, below };
}

export function updateActionArc(state: State, camera: View['camera'], screen: View['screen']) {
  const { game: g, choice, paused, aim } = state;
  if (!choice || aim || !current(g, choice)) {
    state.choice = undefined;
    visible('action-arc', false);
    return;
  }
  const { cell, offset, id } = choice;
  if (choice.room === 'guard' && (!choice.preview || !choice.plan))
    choice.plan = guardPlan(g, choice.id, cell, paused);
  const plan = choice.room === 'guard' ? choice.plan : undefined;
  const base = choice.room === 'guard' ? screen(choice.position, 1.65)
    : choice.room === 'vent' ? ventScreen(screen, cell) : screen(cell);
  const p = pt(base.x + offset.x * camera.s, base.y + offset.y * camera.s);
  const steps = plan ? choice.preview === 'walk' ? plan.walkSteps : plan.steps : g.player.planWalk(cell, paused);
  const walk = !!(plan ? plan.walkSteps : steps)?.length;
  const layout = arcLayout(p, camera.frame, walk);
  if (plan?.forecast && !layout.below) {
    const post = screen(plan.forecast.stop.p);
    const silhouette = Math.min(1.35, Math.max(.8, camera.s * 4)) * 58;
    layout.y = Math.max(camera.frame.y + 10, Math.min(layout.y, post.y - silhouette - 122));
  }
  // Leave both ends of a slide visible, including the barrel moving up the screen.
  if (!layout.below && (id === 'barrel' || id === 'cart')) {
    const top = screen(choice.position, id === 'barrel' ? 1.95 : 2.1);
    layout.y = Math.max(camera.frame.y, Math.min(layout.y, top.y - 126));
  }
  // Leave the reader and guard's belt visible below the locked case.
  if (layout.below && id === 'case' && g.cargo.behindDoor && !walk)
    layout.x = Math.max(camera.frame.x + 88, layout.x - 96);
  const arc = element('action-arc');
  choice.effect = choice.preview === 'walk' ? undefined : consequence(g, choice, paused);
  arc.classList.toggle('noisy', !!choice.effect?.noise);
  arc.classList.toggle('warning', !!choice.effect?.warning || !!(plan?.danger.length && !plan.near && !plan.inspect));
  arc.classList.toggle('reader', !!choice.effect?.move || !!plan || id === 'door' || id === '10');
  const walkLabel = element('arc-walk-label');
  const walkText = plan?.approach ? 'Подойти' : 'Идти';
  if (walkLabel.textContent !== walkText) walkLabel.textContent = walkText;
  arc.style.translate = Math.round(layout.x) + 'px ' + Math.round(layout.y) + 'px';
  // A single action can sit closer to the edge than its full title.
  const frame = camera.frame;
  const titleX = Math.max(frame.x + 116, Math.min(frame.x + frame.width - 116, layout.x));
  arc.style.setProperty('--title-x', (titleX - layout.x) + 'px');
  arc.style.setProperty('--pin-x', (p.x - layout.x) + 'px');
  arc.style.setProperty('--pin-y', (p.y - layout.y) + 'px');
  arc.classList.toggle('below', layout.below);
  arc.classList.toggle('single', !walk);
  const title = element('arc-title');
  const name = arcTitle(choice);
  if (title.textContent !== name) title.textContent = name;
  if (plan) arc.setAttribute('aria-description', plan.pass);
  else arc.removeAttribute('aria-description');
  const label = element('arc-label');
  const text = caption(g, choice);
  element('arc-use').disabled = !!plan?.disabled || choice.room === 'vent' && (
    (id === 'wires' && g.security.circuit !== 'armed') || (id === 'tools' && g.devices.toolsEmpty) ||
    (id === 'monitor' && g.devices.monitorOn));
  if (label.textContent !== text) label.textContent = text;
  visible('arc-walk', walk);
  visible('action-arc', true);
  return { ...layout, steps };
}

export function bindActionArc(state: State, sync: Sync, finish: () => void, signal: AbortSignal) {
  function dismiss() {
    if (!state.choice) return;
    state.choice = undefined;
    sync();
  }
  document.addEventListener('keydown', e => {
    if (state.choice && e.key === 'Escape') dismiss();
  }, { signal });
  document.addEventListener('pointerdown', e => {
    if (state.choice && e.target instanceof Element && !e.target.closest('#action-arc,canvas')) dismiss();
  }, { signal, capture: true });
  element('arc-dismiss').addEventListener('click', dismiss, { signal });
  for (const action of ['walk', 'use'] as const) {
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
      if (!choice) return;
      state.choice = undefined;
      if (!aim && current(g, choice)) {
        if (choice.room === 'guard') {
          const plan = choice.plan ?? guardPlan(g, choice.id, choice.cell, paused);
          if (action === 'walk') {
            if (plan.walk) g.player.go(plan.walk, paused);
          } else if (plan.inspect && !choice.inspect) {
            state.choice = { ...choice, inspect: true, preview: undefined };
          } else if (plan.meeting && !plan.disabled) g.theft.intercept(plan.meeting, paused);
          else if (plan.steal && !plan.disabled) g.theft.approachPass(choice.id, plan.steal, paused);
        } else if (action === 'walk') g.player.go(choice.cell, paused);
        else if (choice.room === 'vent') g.ventilation.operate(choice.id, paused);
        else if (choice.id === '10') g.transfer.approach(paused);
        else fixtures[choice.id].activate(g, paused);
        if (g.outcome) finish();
      }
      sync();
    }, { signal });
  }
}
