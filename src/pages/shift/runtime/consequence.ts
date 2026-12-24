import { barrelStop, fixed, fixtures, pt, relay, same, type Game, type Point } from '../../../entities/shift';
import type { ActionChoice } from './session';

export type Consequence = {
  title: string;
  detail: string;
  noise?: boolean;
  warning?: boolean;
  move?: { kind: 'cart' | 'barrel' | 'rail' | 'tunnel'; from: Point; to: Point };
};

export function consequence(g: Game, choice: ActionChoice, paused: boolean): Consequence | undefined {
  if (choice.room === 'guard') return;
  const warn = (title: string, detail: string) => ({ title, detail, warning: true });
  const noise = (title: string, detail: string) => ({ title, detail, noise: true });
  if (choice.room === 'vent') {
    switch (choice.id) {
      case 'wires': return g.security.circuit === 'armed'
        ? { title: 'Кабель К-17', detail: 'Отключит лазеры хранилища' } : undefined;
      case 'valve': return { title: 'Вентиль', detail: g.devices.steamPrimed ? 'Отменит подачу пара' : 'Пар при выходе в приёмку' };
      case 'monitor': return { title: 'Камеры', detail: 'Красный огонь укажет на охрану' };
      case 'duct': return { title: 'Приёмка · 10', detail: g.vault.hasCard ? 'Подъём за ящиками' : 'Здесь хранится запасная карта №09' };
      case 'exit': return g.props.barrel === fixed.service && same(g.player.pos, relay.exit)
        ? noise('Бочка над люком', 'Скрежет на складе') : undefined;
    }
    return;
  }
  const { id } = choice;
  if (id === '10') {
    if (g.transfer.needsPass) return warn('Приёмка', 'Нужен пропуск №10');
    if (g.cargo.carried && !g.delivery) return warn('Дверь №10', 'С кейсом нельзя');
    if (g.door10.receivingBlocker) return warn('Дверь №10', 'В проходе охранник');
    return { title: 'Дверь №10', detail: g.door10.inside ? 'Возврат на склад' : 'Вход в приёмку' };
  }
  const delay = fixtures[id].def.cooldown?.(g);
  if (delay) return warn(fixtures[id].def.label, 'Повтор через ' + Math.ceil(delay) + ' с');
  switch (id) {
    case 'cart':
    case 'barrel': {
      const cart = id === 'cart';
      const from = cart ? g.props.cart : g.props.barrel;
      const to = cart ? pt(from.x + 1, from.y) : barrelStop;
      const title = cart ? 'Грузовая платформа' : 'Бочка';
      if (cart && !g.props.canRoll(1)) return warn(title, from.x >= 5 ? 'Конец рельса' : 'Путь занят');
      const plan = g.actions.planInteraction(id, paused);
      if (!plan) return warn(title, 'Нет подхода');
      if (cart ? g.props.cartBlocked(to, plan.steps.at(-1) ?? g.player.pos) : g.props.barrelBlocked)
        return warn(title, 'Место для сдвига занято');
      const masked = !cart && g.props.muffled(from);
      return { title, detail: cart ? 'Вправо · Грохот на 5 с' : masked ? 'Сейчас скрежет заглушён' : 'Откроет люк · Громкий скрежет',
        noise: !masked, move: { kind: id, from, to } };
    }
    case 'rail':
    case 'tunnel': {
      const title = id === 'rail' ? 'Перила' : 'Лаз под стеллажом';
      const plan = g.actions.planInteraction(id, paused);
      const from = plan?.steps.at(-1) ?? g.player.pos;
      const to = plan && g.passages.exit(id, from);
      if (!to) return warn(title, 'Нет подхода');
      if (id === 'rail' && g.passages.blocked(to)) return warn(title, 'Выход занят охраной');
      const loud = !!g.passages.noise(id);
      const danger = g.passages.blocked(to) || g.guards.some(n => n.inside === g.door10.inside && n.drawsSector(g) && n.sees(g, to));
      const detail = id === 'rail' ? g.cargo.carried ? 'Бросок кейса' : g.player.quiet ? 'Прыжок тише' : 'Шумный прыжок'
        : loud ? 'Скрежет кейса' : 'Можно затаиться';
      return { title, detail: detail + (danger ? ' · Выход на виду' : ''), noise: loud, warning: danger,
        move: { kind: id, from, to } };
    }
    case 'radio': return g.props.radioAt ? { title: 'Радио', detail: 'Отменит таймер' } : noise('Радио', 'Зазвучит через 4 с');
    case 'lift': return !g.cargo.carried ? noise('Звонок лифта', 'Может привлечь охрану') :
      g.security.alarm ? warn('Лифт', 'Заблокирован тревогой') : undefined;
    case 'computer': return g.security.canDiagnose ? { title: 'Диагностика', detail: 'Лазеры погаснут на 8 с' } : undefined;
    case 'door':
      if (g.vault.doorLocked) return warn('Дверь №09', 'Заблокирована · Обход через перила');
      if (!g.vault.hasCard && !g.vault.open) return warn('Хранилище', 'Запасная карта №09 в приёмке');
      if (g.vault.vaultOccupied) return warn('Дверь №09', 'В проходе охранник');
      if (g.vault.open) return noise('Закрыть №09', g.security.circuit === 'armed' ? 'Лазеры включатся снова' : 'Шум створки');
      return { title: 'Открыть №09', detail: g.security.circuit === 'armed' ? 'Лазеры погаснут до закрытия' : 'Проход к кейсу К-17' };
    case 'case':
      if (g.cargo.behindDoor) return warn('Кейс К-17', g.vault.doorLocked ? 'Обход через перила' : 'Сначала открой дверь №09');
      return g.security.sensorsArmed && g.cargo.parcel.kind === 'home'
        ? warn('Кейс К-17', 'Лазеры активны · Риск тревоги') : undefined;
    case 'light': return g.props.power ? warn('Щиток', 'Погаснет свет · Возможна проверка') : undefined;
    case 'locker': return g.vision.danger ? warn('Шкаф', 'Охрана видит Рэна') : { title: 'Шкаф', detail: 'Укрытие от патруля' };
    case 'service': return warn('Вентиляция · B1', 'Охрана может проверить люк');
    case 'duct': return { title: 'Вентиляция · B1', detail: 'Спуск к кабелю лазеров' };
    case 'purge': return { title: 'Продувка', detail: 'Пар закроет обзор на 8 с' };
    case 'belt': return noise('Ложная отгрузка', 'Вызов к лифту через 3 с');
    case 'relay': return { title: 'Ретранслятор', detail: 'Отключит рацию охраны' };
    case 'cabinet': return { title: 'Запасная карта №09', detail: 'Открывает хранилище на складе' };
  }
}
