import { createRenControls } from '../../shared/ren/controls';
import type { Cell } from '../lab/path';
import type { HubWalk, Interaction } from './hub-walk';

type Hub = {
  walk(): Pick<HubWalk, 'moving' | 'paused' | 'go' | 'stop' | 'resume' | 'cancel'>;
  blocked(): boolean;
  quiet(): boolean;
  toggle(): void;
  leave(): void;
  status(text: string): void;
};

export function createHubRen(hub: Hub) {
  function showDestination() {
    hub.status(hub.walk().moving ? 'Коснись Рэна, чтобы остановиться' : 'Коснись Рэна, чтобы открыть меню');
  }

  function go(to: Cell, goal?: Interaction, steps?: Cell[]) {
    if (!hub.walk().go(to, goal, steps)) return;
    hub.leave();
    showDestination();
  }

  return createRenControls<{ to: Cell; goal: Interaction }>({
    get moving() { return hub.walk().moving; },
    get canResume() { return hub.walk().paused; },
    get quiet() { return hub.quiet(); },
    allows: () => !hub.blocked(),
    move: (to, steps) => go(to, undefined, steps),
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
