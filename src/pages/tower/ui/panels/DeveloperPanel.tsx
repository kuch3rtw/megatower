import { formatCalendarDate, lastCalendarDay, parseCalendarDate } from '../../../../shared/lib/calendar-clock';
import { trafficActivities } from '../../model/constants';
import { useGame } from '../../model/store';
import styles from '../tower.module.less';

const speeds = [1, 5, 10, 60] as const;

export function DeveloperPanel({ onClose, onExit, onReset }: {
  onClose: () => void;
  onExit: () => void;
  onReset: () => void;
}) {
  const {
    game, resetting, running, simulationSpeed,
    advanceCalendar, completeActivity, completeAllActivities, setSimulationSpeed, run
  } = useGame();
  const day = game.calendarDay;
  const completion = trafficActivities.filter(({ name }) => game.done.includes(name)).length;

  return <aside className={`${styles['control-panel']} ${styles['developer-sheet']}`} aria-label="Режим разработчика">
    <header className={styles['control-heading']}>
      <h2>Тестовое сохранение</h2>
      <button type="button" className={styles['dialog-close']} aria-label="Закрыть панель" onClick={onClose}>×</button>
    </header>
    <div className={styles['developer-panel']}>
      {day !== undefined && <fieldset disabled={resetting}>
        <legend>Календарь</legend>
        <p><time dateTime={formatCalendarDate(day)}>{formatCalendarDate(day)}</time> · Прошло дней: {game.day - 1}</p>
        <div className={styles.modes}>
          <button type="button" disabled={day >= lastCalendarDay} onClick={() => advanceCalendar(day + 1)}>Следующий день</button>
          <button type="button" disabled={day + 7 > lastCalendarDay} onClick={() => advanceCalendar(day + 7)}>+7 дней</button>
        </div>
        <form key={day} onSubmit={event => {
          event.preventDefault();
          const value = new FormData(event.currentTarget).get('date');
          if (typeof value === 'string') advanceCalendar(parseCalendarDate(value));
        }}>
          <label>Будущая дата <input name="date" type="date" required
            disabled={day >= lastCalendarDay} min={day < lastCalendarDay ? formatCalendarDate(day + 1) : undefined}
            max={formatCalendarDate(lastCalendarDay)} /></label>
          <button type="submit" disabled={day >= lastCalendarDay}>Перейти</button>
        </form>
      </fieldset>}
      <fieldset disabled={resetting}>
        <legend>Ежедневные задания · {Math.round(100 * completion / trafficActivities.length)}%</legend>
        <div className={styles['developer-activities']}>
          {trafficActivities.map(({ name }) => {
            const done = game.done.includes(name);
            return <button type="button" key={name} disabled={done} onClick={() => completeActivity(name)}>
              {name} · {done ? 'Готово' : 'Выполнить'}
            </button>;
          })}
        </div>
        <button type="button" disabled={completion === trafficActivities.length} onClick={completeAllActivities}>Выполнить все</button>
      </fieldset>
      <fieldset disabled={resetting}>
        <legend>Симуляция башни</legend>
        <div className={styles.modes} role="group" aria-label="Скорость симуляции">
          {speeds.map(speed => <button type="button" key={speed} aria-pressed={simulationSpeed === speed}
            onClick={() => setSimulationSpeed(speed)}>×{speed}</button>)}
          <button type="button" aria-pressed={simulationSpeed === 0} onClick={() => setSimulationSpeed(0)}>Пауза</button>
        </div>
        {running && <button type="button" onClick={() => run(false)}>Закрыть башню</button>}
      </fieldset>
      <div className={styles['settings-actions']}>
        <button type="button" className={styles['reset-progress']} disabled={resetting} onClick={onReset}>Сбросить тестовый прогресс</button>
        <button type="button" className={styles['grid-toggle']} disabled={resetting} onClick={onExit}>Выйти из режима</button>
      </div>
    </div>
  </aside>;
}
