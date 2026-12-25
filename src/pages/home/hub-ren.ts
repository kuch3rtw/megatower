import { createRenControls } from '../../shared/ren/controls';
import type { Cell } from '../lab/path';
import type { Fixture } from './furnishings';
import type { HubWalk } from './hub-walk';
import type { Exit } from './route';

type Hub = {
  walk(): Pick<HubWalk, 'moving' | 'paused' | 'exit' | 'go' | 'stop' | 'resume' | 'cancel'>;
  blocked(): boolean;
  quiet(): boolean;
  toggle(): void;
  leave(): void;
  status(text: string): void;
};

export function createHubRen(hub: Hub) {
  function showDestination() {
    const { exit, moving } = hub.walk();
    hub.status(exit ? 'Идём · ' + exit.label
      : moving ? 'Коснись Рэна, чтобы остановиться' : 'Коснись Рэна, чтобы открыть меню');
  }

  function go(to: Cell, goal?: Exit | Fixture) {
    if (!hub.walk().go(to, goal)) return;
    hub.leave();
    showDestination();
  }

  return createRenControls<{ to: Cell; goal: Exit | Fixture }>({
    get moving() { return hub.walk().moving; },
    get canResume() { return hub.walk().paused; },
    get quiet() { return hub.quiet(); },
    allows: () => !hub.blocked(),
    move: to => go(to),
    interact: ({ to, goal }) => go(to, goal),
    stop() {
      if (hub.walk().stop()) hub.status('Путь сохранён · Коснись Рэна, чтобы продолжить');
    },
    resume() {
      if (hub.walk().resume()) showDestination();
      else hub.status('Проход закрыт · Выбери другой путь');
    },
    cancel() {
      hub.walk().cancel();
      hub.status('Путь отменён');
    },
    toggle: hub.toggle,
  });
}

export type HubRen = ReturnType<typeof createHubRen>;
