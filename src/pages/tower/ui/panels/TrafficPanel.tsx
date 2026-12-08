import { memo } from 'react';
import type { Game } from '../../../../entities/tower';
import { trafficActivities } from '../../model/constants';
import type { TrafficActivity } from '../../model/types';
import styles from '../tower.module.less';

type Props = {
  hidden: boolean;
  game: Pick<Game, 'done' | 'traffic'>;
  controlsDisabled: boolean;
  running: boolean;
  canOpen: boolean;
  openLabel: string;
  onOpen: () => void;
  onActivity: (name: TrafficActivity) => void;
};

export const TrafficPanel = memo(function TrafficPanel({ hidden, game, controlsDisabled, running, canOpen, openLabel, onOpen, onActivity }: Props) {
  return (
    <section className={styles['control-section']} hidden={hidden}>
      <button type="button" className={styles['open-button']} disabled={controlsDisabled || running || !canOpen} onClick={onOpen}>
        {running ? 'Башня открыта…' : openLabel}<span aria-hidden="true">↗</span>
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
    </section>
  );
});
