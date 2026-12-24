import { dist, threshold, pace, type Game } from '../../entities/shift';

type Pass = '09' | '10';

export function accessInfo(g: Game, id: Pass) {
  const vault = id === '09';
  const blocked = vault && g.vault.doorLocked;
  const ready = vault ? g.vault.hasCard : g.door10.canEnterReceiving || g.door10.inside;
  const guard = vault ? g.patrolGuard : g.watch;
  const owner = !blocked && !ready && guard?.inside === g.door10.inside && guard.badge(g) === id ? guard : undefined;
  const occupied = vault ? g.vault.vaultOccupied ||
    (!g.patrolGuard.inside && g.player.pos.y >= threshold.y && dist(g.patrolGuard.pos, threshold) < .8)
    : !!g.door10.receivingBlocker;
  const text = blocked ? '№09 заблокирована · Обход через перила'
    : vault && g.vault.open ? '№09 открыта · Пройди через проём'
    : ready && occupied ? 'У двери охранник · Дай ему отойти'
    : g.door10.inside ? 'Выход на склад'
    : ready ? vault ? 'Карта №09 у тебя · Открой хранилище' : 'Карта №10 у тебя · Вход в приёмку'
    : vault ? 'Карта №09 у патрульного' : 'Карта №10 у дежурного в голубом';
  return { blocked, occupied, ready, owner, text };
}

export function createAccessFocus() {
  let previous: Game | undefined;
  let hadNine = false, hadTen = false, inHall = false;
  let acquired: Pass | undefined, until = 0;
  return function accessFocus(g: Game, selected?: Pass, otherChoice = false) {
    const hall = g.zone.warehouse && g.door10.progress === 1;
    if (previous !== g) {
      previous = g;
      acquired = undefined;
    } else if (hall && g.vault.hasCard && (!hadNine || !inHall) && !g.vault.open) {
      acquired = '09';
      until = g.time + 4 * pace;
    } else if (hall && g.door10.hasTen && !hadTen) {
      acquired = '10';
      until = g.time + 4 * pace;
    }
    hadNine = g.vault.hasCard;
    hadTen = g.door10.hasTen;
    inHall = hall;
    if (g.locked || g.ventilation.inside || g.passages.transit || g.door10.progress < 1 || g.lift.moving) return;
    if (!hall || g.time >= until || (acquired === '09' && g.vault.open)) acquired = undefined;
    const id = selected ?? (!otherChoice && !g.chase.local ? acquired : undefined);
    if (!id || (id === '09' && !hall)) return;
    return id;
  };
}
