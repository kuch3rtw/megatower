import { ShiftIcon } from '../../../entities/shift';
import { createSnapshot } from '../../../shared/lib/snapshot';

export const clockView = createSnapshot({
  timer: '00:00', hasCard: false, hasTen: false, armor: false, chance: false,
});

export function Clock() {
  const { timer, hasCard, hasTen, armor, chance } = clockView.useSnapshot();
  const label = 'Рэн' + (armor ? ', броня' : '') + (chance ? ', Последний шанс готов' : '');
  return (
    <div className="clock">
      <b id="timer">{timer}</b>
      <div id="health" aria-label={label}>
        <ShiftIcon name="heart" />
        {armor && <ShiftIcon name="armor" />}
        {chance && <ShiftIcon name="chance" />}
      </div>
      <div className="passes" role="status" aria-label="Пропуска">
        <span id="pass09" hidden={!hasCard}><b>09</b> Хранилище</span>
        <span id="pass10" hidden={!hasTen}><b>10</b> Приёмка</span>
      </div>
    </div>
  );
}
