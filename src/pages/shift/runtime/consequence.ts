import { tunnelRisk } from '../tunnel';
import { barrelStop, fixed, fixtures, pt, relay, same, type Game, type Point } from '../../../entities/shift';
import { accessInfo } from '../access';
import type { ActionChoice } from './session';

export type Consequence = {
  title: string;
  detail: string;
  noise?: boolean;
  warning?: boolean;
  blocked?: boolean;
  move?: { kind: 'cart' | 'barrel' | 'rail' | 'tunnel'; from: Point; to: Point };
};

export function consequence(g: Game, choice: ActionChoice, paused: boolean): Consequence | undefined {
  if (choice.room === 'guard') return;
  const warn = (title: string, detail: string) => ({ title, detail, warning: true });
  const blocked = (title: string, detail: string) => ({ ...warn(title, detail), blocked: true });
  if (choice.id === 'duct' && (g.cargo.carried || !g.ventilation.ductEnabled))
    return blocked('Вентиляция', g.cargo.carried ? 'С кейсом нельзя' : 'Проход закрыт');
  const noise = (title: string, detail: string) => ({ title, detail, noise: true });
  if (choice.room === 'vent') {
    switch (choice.id) {
      case 'tools': return g.devices.toolsEmpty ? blocked('Инструменты', 'Ящик уже пуст')
        : { title: 'Инструменты', detail: 'Гайка для отвлечения охраны' };
      case 'wires': return g.security.circuit === 'armed'
        ? { title: 'Кабель К-17', detail: 'Отключит лазеры хранилища' } : blocked('Кабель', 'Лазеры уже отключены');
      case 'valve': return { title: 'Вентиль', detail: g.devices.steamPrimed ? 'Отменит подачу пара' : 'Пар при выходе в приёмку' };
      case 'monitor': return g.devices.monitorOn ? blocked('Камеры', 'Камеры уже включены')
        : { title: 'Камеры', detail: 'Красный огонь укажет на охрану' };
      case 'duct': return { title: 'Приёмка · 10', detail: g.vault.hasCard ? 'Подъём за ящиками' : 'Здесь хранится запасная карта №09' };
      case 'exit':
        if (g.props.barrel !== fixed.service) return { title: 'Выход', detail: 'Подъём на склад' };
        return same(g.player.pos, relay.exit) ? noise('Бочка над люком', 'Скрежет на складе')
          : blocked('Бочка над люком', 'Подойди к лестнице, чтобы сдвинуть бочку');
    }
  }
  const { id } = choice;
  if (id === '10') {
    if (g.transfer.needsPass) return blocked('Приёмка', 'Пропуск №10 у дежурного в голубом');
    if (g.cargo.carried && !g.delivery) return blocked('Дверь №10', 'С кейсом нельзя');
    const { hazard } = accessInfo(g, '10');
    if (hazard) return blocked('Дверь №10', hazard);
    if (!g.player.planWalk(g.door10.landing, paused)) return blocked('Дверь №10', 'Нет подхода');
    const detail = g.door10.inside ? 'Выход без пропуска'
      : g.vault.hasCard || g.bay.cabinet.empty ? 'Внутри конвейер и отсеки с грузом' : 'Внутри запасная карта №09';
    return { title: 'Дверь №10', detail };
  }
  const delay = fixtures[id].def.cooldown?.(g);
  if (delay) return blocked(fixtures[id].def.label, 'Повтор через ' + Math.ceil(delay) + ' с');
  const mount = fixtures[id].def.mount;
  if (mount && !g.player.planWalk(fixtures[id].def.at(g), paused))
    return blocked(fixtures[id].def.label, 'Нет подхода');
  switch (id) {
    case 'cart':
    case 'barrel': {
      const cart = id === 'cart';
      const from = cart ? g.props.cart : g.props.barrel;
      const to = cart ? pt(from.x - 1, from.y) : barrelStop;
      const title = cart ? 'Грузовая платформа' : 'Бочка';
      if (cart && !g.props.canRoll(-1)) return blocked(title, from.x <= 3 ? 'Конец рельса' : 'Путь занят');
      const plan = g.actions.planInteraction(id, paused);
      if (!plan) return blocked(title, 'Нет подхода');
      if (cart ? g.props.cartBlocked(to, plan.steps.at(-1) ?? g.player.pos) : g.props.barrelBlocked)
        return blocked(title, 'Место для сдвига занято');
      const masked = !cart && g.props.muffled(from);
      return { title, detail: cart ? 'Влево · Грохот на 5 с' : masked ? 'Сейчас скрежет заглушён' : 'Откроет люк · Громкий скрежет',
        noise: !masked, move: { kind: id, from, to } };
    }
    case 'rail':
    case 'tunnel': {
      const title = id === 'rail' ? 'Перила' : 'Лаз под стеллажом';
      if (id === 'tunnel' && g.passages.waitingInside) return { title, detail: 'Продолжить путь под стеллажом' };
      const plan = g.actions.planInteraction(id, paused);
      const from = plan?.steps.at(-1) ?? g.player.pos;
      const to = plan && g.passages.exit(id, from);
      if (!to) return blocked(title, 'Нет подхода');
      if (id === 'rail' && g.passages.blocked(to)) return blocked(title, 'Выход занят охраной');
      const loud = !!g.passages.noise(id);
      if (id === 'tunnel' && choice.preview === 'hide')
        return { title, detail: loud ? 'Внутри · Скрежет кейса' : 'Остановиться внутри', noise:loud,
          move:{kind:id,from,to:fixed.tunnel} };
      const danger = tunnelRisk(g, to);
      const detail = id === 'rail' ? g.cargo.carried ? 'Бросок кейса' : g.player.quiet ? 'Прыжок тише' : 'Шумный прыжок'
        : loud ? 'Скрежет кейса' : 'Сквозной проход';
      return { title, detail: detail + (danger ? ' · Выход на виду' : ''), noise: loud, warning: danger,
        move: { kind: id, from, to } };
    }
    case 'radio': return g.props.radioAt ? { title: 'Радио', detail: 'Отменит таймер' } : noise('Радио', 'Зазвучит через 4 с');
    case 'lift': return !g.cargo.carried ? undefined :
      g.security.alarm ? blocked('Лифт', 'Заблокирован тревогой') : { title: 'Лифт', detail: 'Вывезти кейс со склада' };
    case 'computer':
      if (g.security.diagnosticLeft) return blocked('Компьютер', 'Лазеры погашены ещё на ' + g.security.diagnosticSeconds + ' с');
      return g.security.canDiagnose ? { title: 'Диагностика', detail: 'Лазеры погаснут на 8 с' } : { title: 'Компьютер', detail: 'Прочитать накладную' };
    case 'door': {
      if (g.vault.doorLocked) return blocked('Дверь №09', 'Заблокирована · Обход через перила');
      if (!g.vault.canOperateVault) return blocked('Хранилище', 'Карта у патрульного. Запасная в приёмке');
      const { hazard } = accessInfo(g, '09');
      if (hazard) return g.vault.vaultOccupied ? blocked('Дверь №09', hazard) : warn('Дверь №09', hazard + ' · Риск задержания');
      if (g.vault.open) return noise('Закрыть №09', g.security.circuit === 'armed' ? 'Лазеры включатся снова' : 'Шум створки');
      return { title: 'Открыть №09', detail: g.security.circuit === 'armed' ? 'Лазеры погаснут до закрытия' : 'Проход к кейсу К-17' };
    }
    case 'case':
      if (g.cargo.viaReader)
        return { title: 'Кейс К-17', detail: 'Рэн откроет №09 по карте' };
      if (g.cargo.behindDoor) return blocked('Кейс К-17', g.vault.doorLocked ? 'Обход через перила' : 'Сначала открой дверь №09');
      if (g.cargo.acrossRail && !g.player.route.length) return { title: 'Кейс К-17', detail: 'Сначала нужно перелезть через перила' };
      return g.security.sensorsArmed && g.cargo.parcel.kind === 'home'
        ? warn('Кейс К-17', 'Лазеры активны · Риск тревоги') : { title: 'Кейс', detail: 'Доставь К-17 в лифт' };
    case 'light': return g.props.power ? warn('Щиток', 'Погаснет свет · Возможна проверка') : { title: 'Щиток', detail: 'Включить свет в обеих комнатах' };
    case 'locker': return g.player.hidden ? { title: 'Шкаф', detail: 'Рэн в укрытии' } : g.vision.danger ? warn('Шкаф', 'Охрана видит Рэна') : { title: 'Шкаф', detail: 'Укрытие от патруля' };
    case 'service': return warn('Вентиляция · B1', 'Охрана может проверить люк');
    case 'duct': return { title: 'Вентиляция · B1', detail: 'Спуск к кабелю лазеров' };
    case 'purge': return { title: 'Продувка', detail: 'Пар закроет обзор на 8 с' };
    case 'belt': return noise('Ложная отгрузка', 'Вызов к лифту через 3 с');
    case 'relay': return { title: 'Ретранслятор', detail: 'Отключит рацию охраны' };
    case 'cache': return { title: 'Отсек S-8', detail: 'Дополнительный заряд «Последнего шанса»' };
    case 'cabinet': return { title: 'Запасная карта №09', detail: 'Открывает хранилище на складе' };
  }
}
