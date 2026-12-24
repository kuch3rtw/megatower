import { ventScreen } from '../ventilation';
import { fixtures, fixed, pt, relay, same, type Game, type Point, type RelayAction } from '../../../entities/shift';
import { element, visible } from './dom';
import type { ShiftSession, Sync, View, ActionChoice } from './session';

type State = Pick<ShiftSession, 'game' | 'paused' | 'aim' | 'choice'>;

function current(g: Game, choice: ActionChoice) {
  if (g.locked || g.door10.progress < 1 || g.passages.transit || g.player.hidden || g.devices.cutting) return false;
  if (choice.room === 'vent') return g.ventilation.inside;
  if (g.ventilation.inside || g.door10.inside !== (choice.room === 'bay')) return false;
  const { id, position } = choice;
  if (id === '10') return same(position, g.door10.landing);
  if (id === 'case' && !g.cargo.canPickUp) return false;
  if (id === 'barrel' && !g.props.canShiftBarrel) return false;
  if (id === 'service' && !g.props.canService) return false;
  return !fixtures[id].def.spent?.(g) && same(position, fixtures[id].def.at(g));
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
  if (choice.room === 'vent') return ventCaption(g, choice.id);
  const { id } = choice;
  switch (id) {
    case '10': return g.door10.inside ? 'На склад' : 'К двери 10';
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
    case 'rail': return g.cargo.carried ? 'Перебросить' : 'Перемахнуть';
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
  const base = choice.room === 'vent' ? ventScreen(screen, cell) : screen(cell);
  const p = pt(base.x + offset.x * camera.s, base.y + offset.y * camera.s);
  const steps = g.player.planWalk(cell, paused);
  const walk = !!steps?.length;
  const layout = arcLayout(p, camera.frame, walk);
  const arc = element('action-arc');
  arc.style.translate = Math.round(layout.x) + 'px ' + Math.round(layout.y) + 'px';
  arc.style.setProperty('--pin-x', (p.x - layout.x) + 'px');
  arc.style.setProperty('--pin-y', (p.y - layout.y) + 'px');
  arc.classList.toggle('below', layout.below);
  arc.classList.toggle('single', !walk);
  arc.setAttribute('aria-label', choice.room === 'vent' ? 'Вентиляция' :
    choice.id === '10' ? 'Дверь 10' : fixtures[choice.id].def.label);
  const label = element('arc-label');
  const text = caption(g, choice);
  element('arc-use').disabled = choice.room === 'vent' && (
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
        if (action === 'walk') g.player.go(choice.cell, paused);
        else if (choice.room === 'vent') g.ventilation.operate(choice.id, paused);
        else if (choice.id === '10') g.transfer.approach(paused);
        else fixtures[choice.id].activate(g, paused);
        if (g.outcome) finish();
      }
      sync();
    }, { signal });
  }
}
