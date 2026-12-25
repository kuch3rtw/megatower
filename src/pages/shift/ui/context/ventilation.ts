import { dist, fixed, patrolStatus, relay, shows } from '../../../../entities/shift';
import type { ContextRule } from './panel';

export const ventilationContext: ContextRule = ({ g, hintMode }, panel) => {
  if (g.ventilation.changingFloor) {
    const bay = g.passages.transit?.id === 'duct';
    panel.text('Лестница · B1', !g.passages.transit?.up ? 'Спуск в вентиляцию' : bay ? 'Подъём в приёмку' : 'Подъём на склад');
    return true;
  }
  if (g.ventilation.inside) {
    const atWarehouse = dist(g.player.pos, relay.exit) < .1;
    const atBay = dist(g.player.pos, relay.duct) < .1;
    const blocked = g.props.barrel === fixed.service;
    const nearCable = dist(g.player.pos, relay.wires) <= 1;
    const station = (['tools','monitor','valve'] as const).find(id => dist(g.player.pos,relay[id]) <= 1);
    const status = station === 'tools' ? g.devices.toolsEmpty ? 'Ящик пуст' : 'Ящик с инструментами'
      : station === 'monitor' ? g.devices.monitorOn ? 'Красный огонь — у люка охрана' : 'Камеры над люками'
      : station === 'valve' ? g.devices.steamPrimed ? 'Пар готов к выходу в приёмку' : 'Продувка у короба №09'
      : '';
    const danger = (g.hatch.guardingHatch || g.hatch.approachingHatch) && dist(g.player.pos, relay.exit) <= 2;
    panel.text('B1 · Вентиляция', danger ? patrolStatus(g, shows(hintMode, 'advice'))
      : g.devices.cutting ? 'Рэн режет провода'
      : g.player.route.length ? 'Коснись пола, чтобы сменить цель'
      : atWarehouse ? (blocked ? 'Сверху бочка · Будет шумно' : g.vision.sees(fixed.service) ? 'На выход смотрит охрана' : 'Лестница на склад')
      : atBay ? 'Выход за ящиками'
      : nearCable ? (g.security.circuit === 'off' ? 'Провода перерезаны' : 'Питание лазеров К-17')
      : status || 'Рэн идёт пригнувшись', 'system',
      danger || g.devices.cutting || (!g.player.route.length && (atWarehouse || atBay || nearCable || station)) ? 'feedback' : 'advice');
    if (g.player.route.length) panel.button('Стоп', 'stop');
    else if (!g.devices.cutting) {
      if (atWarehouse) panel.button(blocked ? 'Сдвинуть' : 'На склад', { kind: 'vent', id: 'exit' }, 'primary');
      else if (atBay) panel.button('В приёмку', { kind: 'vent', id: 'duct' }, 'primary');
      else if (nearCable && g.security.circuit === 'armed') panel.button('Перерезать', { kind: 'vent', id: 'wires' }, 'primary');
      else if (station && !(station === 'tools' && g.devices.toolsEmpty || station === 'monitor' && g.devices.monitorOn))
        panel.button(station === 'tools' ? 'Обыскать' : station === 'monitor' ? 'Включить' :
          g.devices.steamPrimed ? 'Отменить' : 'Подать пар', { kind: 'vent', id: station }, 'primary');
      else panel.button('Карта', 'map');
    }
    return true;
  }
  if (g.ventilation.order === 'duct') {
    panel.text('К решётке', 'В вентиляцию', 'action');
    panel.button('Стоп', 'resetIntent');
    return true;
  }
  return false;
};
