import { useEffect, useRef } from 'react';
import type { Character, DialogueCursor } from '../../../entities/story';
import styles from './story.module.less';

type Props = {
  cursor: DialogueCursor;
  character: Character;
  text: string;
  total: number;
  onAdvance: (cursor: DialogueCursor) => void;
};

export function StoryDialogue({ cursor, character, text, total, onAdvance }: Props) {
  const next = useRef<HTMLButtonElement>(null);
  useEffect(() => { next.current?.focus({ preventScroll: true }); }, [cursor.scene]);

  return (
    <section className={styles.dialogue} aria-label="Сюжетный диалог">
      {character.portrait
        ? <img className={styles.portrait} src={character.portrait} alt="" />
        : <span className={styles.portrait} aria-hidden="true">{character.initials}</span>}
      <div className={styles.line} aria-live="polite" aria-atomic="true">
        <strong>{character.name}</strong>
        <p>{text}</p>
      </div>
      <div className={styles.actions}>
        <span aria-label={`Реплика ${cursor.line + 1} из ${total}`}>{cursor.line + 1} / {total}</span>
        <button ref={next} type="button" onClick={() => onAdvance(cursor)}>
          {cursor.line + 1 === total ? 'Завершить' : 'Далее'}
        </button>
      </div>
    </section>
  );
}
