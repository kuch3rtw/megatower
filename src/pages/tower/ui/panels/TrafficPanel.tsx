import type { Game } from '../../../../entities/tower';
import { trafficActivities } from '../../model/constants';
import type { TrafficActivity } from '../../model/types';
import styles from '../tower.module.less';

type Props = {
  hidden: boolean;
  game: Pick<Game, 'done' | 'traffic'>;
  controlsDisabled: boolean;
  running: boolean;
  onOpen: () => void;
  onActivity: (name: TrafficActivity) => void;
  onNextDay: () => void;
};

export function TrafficPanel({ hidden, game, controlsDisabled, running, onOpen, onActivity, onNextDay }: Props) {
  return (
    <section className={styles['control-section']} hidden={hidden}>
      <button type="button" className={styles['open-button']} disabled={controlsDisabled || running || !game.traffic} onClick={onOpen}>
        {running ? 'Башня открыта…' : 'Открыть башню'}<span aria-hidden="true">↗</span>
      </button>
      <p className={styles['traffic-hint']}>Отмечай выполненные дела. Каждое даёт трафик раз за игровой день.</p>
      <div className={`${styles['horizontal-strip']} ${styles['traffic-activities']}`}>
        {trafficActivities.map(({ name, traffic }) => {
          const done = game.done.includes(name);
          return (
            <button
              type="button"
              key={name}
              className={styles['activity-button']}
              disabled={controlsDisabled || done}
              onClick={() => onActivity(name)}
            >
              <span>{name}</span><span>{done ? 'Готово ✓' : `+${traffic}`}</span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className={styles['next-day']}
        disabled={controlsDisabled}
        onClick={onNextDay}
      >Следующий тестовый день</button>
    </section>
  );
}
