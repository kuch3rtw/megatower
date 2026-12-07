import type { Game } from '../../../../entities/tower';
import styles from '../tower.module.less';

const activities = [
  { name: 'Тренировка', traffic: 20 },
  { name: 'Прогулка', traffic: 10 },
  { name: 'Чтение', traffic: 8 },
  { name: 'Учёба', traffic: 8 },
  { name: 'Работа над проектом', traffic: 8 },
  { name: 'Уборка', traffic: 5 },
  { name: 'Готовка', traffic: 5 }
];

type Props = {
  hidden: boolean;
  game: Pick<Game, 'done' | 'traffic'>;
  controlsDisabled: boolean;
  running: boolean;
  onOpen: () => void;
  onActivity: (name: string, traffic: number) => void;
  onNextDay: () => void;
};

export function TrafficPanel({ hidden, game, controlsDisabled, running, onOpen, onActivity, onNextDay }: Props) {
  return (
    <section className={styles['control-section']} hidden={hidden}>
      <button type="button" className={styles['open-button']} disabled={controlsDisabled || running || !game.traffic} onClick={onOpen}>
        {running ? 'Башня открыта…' : 'Открыть башню'}<span aria-hidden="true">↗</span>
      </button>
      <p className={styles['traffic-hint']}>Отмечай выполненные дела. Каждое даёт трафик раз за игровой день.</p>
      <div className={`${styles['activity-list']} ${styles['traffic-activities']}`}>
        {activities.map(({ name, traffic }) => {
          const done = game.done.includes(name);
          return (
            <button
              type="button"
              key={name}
              className={styles['activity-button']}
              disabled={controlsDisabled || done}
              onClick={() => onActivity(name, traffic)}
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
