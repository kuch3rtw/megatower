import type { ReactNode } from 'react';
import styles from './story.module.less';

type Props = { title: string; description: string; completed: boolean; current: number; target: number; action?: ReactNode };

export function StoryObjective({ title, description, completed, current, target, action }: Props) {
  return (
    <section className={styles.objective} aria-label="Текущее сюжетное задание">
      <div className={styles.objectiveHeading}>
        <strong>{title}</strong>
        <span>{completed ? 'Выполнено' : `В процессе · ${current}/${target}`}</span>
      </div>
      {!completed && <p>{description}</p>}
      {action && <div className={styles.objectiveActions}>{action}</div>}
    </section>
  );
}
