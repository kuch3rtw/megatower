import { pace, type Game } from '../../entities/shift';
import type { FrameOptions } from './render/frame-options';

export function createOrientation() {
  let game: Game | undefined;
  const visited = new Set<string>();
  let current: FrameOptions['intro'];
  let until = 0;
  return (g: Game, enabled: boolean) => {
    if (game !== g) {
      game = g;
      visited.clear();
      current = undefined;
    }
    if (!g.started || g.lift.moving || g.locked || g.ventilation.changingFloor || g.passages.transit || g.door10.blend < 1) return;
    const room = g.ventilation.inside ? 'vent' : g.door10.inside ? 'bay' : 'hall';
    if (room !== current) {
      current = room;
      until = visited.has(room) ? 0 : g.time + 5 * pace;
      visited.add(room);
    }
    if (enabled && g.time < until && !g.chase.local && !g.vision.danger && !g.player.route.length && !g.player.hidden) return room;
  };
}
