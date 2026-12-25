import type { Cell } from '../lab/path';
import { actions, FurnitureAction, hints, names, use, type Fixture } from './furnishings';

type Actions = {
  go(target: Cell, fixture?: Fixture): void;
  inspect(id: 'desk' | 'board'): void;
  status(text: string): void;
  mail(visible: boolean): void;
};

const icons = {
  safe:'M4 4h24v24H4z M8 9h3m-3 14h3M21 16a5 5 0 1 1-10 0 5 5 0 1 1 10 0M16 11v4m7-5v12',
  board:'M4 7l8-3 8 3 8-3v21l-8 3-8-3-8 3z M12 4v21m8-18v21M7 17l3-3 6 5 9-9',
  desk:'M3 5h26v18H3z M9 28h14m-7-5v5M8 11l4 3-4 3m7 0h7',
};

export function createFixtureActions({ go, inspect, status, mail }: Actions) {
  const action = new FurnitureAction();
  const state: Readonly<Pick<FurnitureAction, 'current' | 'pose' | 'door' | 'slide'>> = action;
  const readMail = () => inspect('desk');

  function start(id: Fixture) {
    action.start(id);
    status(names[id]);
    return id === 'bunk' ? Math.PI / 2 : id === 'board' ? Math.atan2(.88, -1.34) : Math.PI;
  }

  function leave() {
    action.leave();
    mail(false);
  }

  function advance(dt: number) {
    if (!action.current) return false;
    const done = action.tick(dt);
    if (done) {
      status(done === 'safe' ? 'Сейф открыт' : done === 'board' ? 'Записи Рэна' : 'Коснись пола, чтобы встать');
      if (done === 'board') {
        inspect(done);
        action.leave();
      }
      if (done === 'desk') mail(true);
    }
    // Finish standing up before the first step of a queued walk.
    return true;
  }

  function menu(id: Fixture, pos: Readonly<Cell>, moving: boolean) {
    const active = action.current === id && !action.leaving;
    const atDesk = active && id === 'desk' && action.progress === 1;
    const stand = active && (id === 'bunk' || id === 'desk');
    const label = stand ? 'Встать' : active && id === 'safe' ? 'Закрыть сейф' : use[id];
    const cell = actions[id].at;
    const nearby = !moving && pos.x === cell.x && pos.y === cell.y;
    return {
      quiet: stand,
      subject: {
        title: names[id], hint: hints[id], action: label, walkLabel: atDesk ? 'Почта' : 'Подойти',
        icon: stand || id === 'bunk' ? undefined : icons[id],
      },
      resume: atDesk ? readMail : nearby ? undefined : () => go(cell),
      toggle: () => active ? go(pos) : go(cell, id),
    };
  }

  return { state, wake:()=>action.wake(), start, leave, advance, menu, readMail };
}
