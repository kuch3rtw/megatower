import { talkDuration, type Game, type Guard } from '../../../entities/shift';

export function stopWindow(g: Game, guard: Guard) {
  if (g.watch?.talking) return { left: Math.max(0, talkDuration - g.time), total: talkDuration };
  return { left: guard.wait, total: Math.max(guard.stop.wait, guard.wait) };
}
