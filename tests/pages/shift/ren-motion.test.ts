import { expect, it } from 'vitest';
import { Game, mods, pt } from '../../../src/entities/shift';
import { togglePart, type Kit } from '../../../src/pages/shift/kit';
import { Motion } from '../../../src/pages/shift/motion';
import { RenMotion } from '../../../src/pages/shift/ren-motion';

it('keeps the hub stride, quiet walk and idle gestures in sync with Ren in the mission', () => {
  const kit = { loadout: [...mods], armored: true };
  const game = new Game(kit.loadout, kit.armored);
  const mission = new Motion(false);
  const hub = new RenMotion(kit);
  const buffer = hub.bones;
  for (let i = 0; i <= 160; i++) {
    const time = i / 20;
    const moving = i >= 60 && i < 100;
    const p = pt(6, 7 - Math.min(40, Math.max(0, i - 60)) / 20);
    game.player.pos = p;
    game.player.facing = time;
    game.player.route = moving ? [p] : [];
    game.player.quiet = i >= 80 && i < 120;
    mission.update(game, time);
    hub.update(time, time, p, moving, game.player.quiet);
    expect(hub.bones).toBe(buffer);
    expect(hub.yaw).toBe(mission.yaw);
    expect(hub.bones).toEqual(mission.bones);
  }
});

it('refreshes workshop attachments in place even with motion reduction enabled', () => {
  const kit: Kit = { loadout: [], armored: false };
  const model = new RenMotion(kit);
  for (const enabled of [false, true, false]) {
    if (kit.armored !== enabled) {
      for (const part of [...mods, 'armor'] as const) togglePart(kit, part);
    }
    model.update(0, .55);
    for (let id = 20; id <= 25; id++) expect(model.bones[id * 16 + 15]).toBe(Number(enabled));
  }
});
