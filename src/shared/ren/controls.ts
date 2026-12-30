import { renCommand, type RenCommand } from './tap';

type Cell = { x: number; y: number };
type Commands<T> = {
  move(to: Cell, steps?: Cell[]): void;
  stop(): void;
  resume(): void;
  toggle(): void;
  cancel(): void;
  interact(target: T): void;
};

export type SelfMenu = {
  quiet: boolean;
  toggle(): void;
  resume?: () => void;
  cancel?: () => void;
};

type Room<T> = Commands<T> & {
  readonly moving: boolean;
  readonly canResume: boolean;
  readonly quiet: boolean;
  allows(command: keyof Commands<T> | 'self'): boolean;
};

// Read the current room again on release and on menu activation. A press
// keeps its original meaning even if Ren finishes walking under the pointer.
export function createRenControls<T>(room: Room<T>) {
  function stop() {
    if (room.moving && room.allows('stop')) room.stop();
  }
  function resume() {
    if (!room.moving && room.canResume && room.allows('resume')) room.resume();
  }
  const canToggle = () => room.allows('toggle');
  function toggle() {
    if (canToggle()) room.toggle();
  }
  function cancel() {
    if (room.allows('cancel')) room.cancel();
  }
  function cancelSaved() {
    if (!room.moving && room.canResume) cancel();
  }
  function pressSelf() {
    return room.allows('self') ? renCommand(room.moving) : undefined;
  }
  function self(command: RenCommand, open: (menu: SelfMenu) => void) {
    if (!room.allows('self')) return;
    if (command === 'stop') return stop();
    if (room.moving) return;
    const saved = room.canResume;
    open({
      quiet: room.quiet, toggle,
      resume: saved && room.allows('resume') ? resume : undefined,
      cancel: saved && room.allows('cancel') ? cancelSaved : undefined,
    });
  }
  function move(to: Cell, steps?: Cell[]) {
    if (room.allows('move')) room.move(to, steps);
  }
  function interact(target: T) {
    if (room.allows('interact')) room.interact(target);
  }
  return { move, stop, resume, canToggle, toggle, cancel, pressSelf, self, interact };
}
