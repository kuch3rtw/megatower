import { expect, it, vi } from 'vitest';
import { forecastParticipants } from '../../../src/entities/shift/model/session/forecast-fork';
import { SessionSystem } from '../../../src/entities/shift/model/systems/mission-system';
import { Game, Guard, forecastPatrol, pt } from '../../../src/entities/shift';

it('samples every sixth step of a single independent six-second run', () => {
  const patrolGuard = { pos: pt(0, 0) };
  const tick = vi.fn((dt: number) => { patrolGuard.pos = pt(patrolGuard.pos.x + 1, dt); });
  const forkForForecast = vi.fn(() => ({ patrolGuard, tick }));
  const points = forecastPatrol({ forkForForecast });
  expect(forkForForecast).toHaveBeenCalledOnce();
  expect(tick).toHaveBeenCalledTimes(120);
  expect(points).toEqual(Array.from({ length: 20 }, (_, i) => pt(6 * (i + 1), .05)));
});

it('keeps delayed effects and pursuit independent while dropping pending player input', () => {
  const g = new Game(['optic'], true);
  g.start();
  g.time = 8;
  g.player.headTo(pt(6, 6));
  g.player.queueOrder({ id: 'radio', dir: 0, label: 'radio', state: false });
  g.player.leavingLocker = true;
  g.passages.transit = { id: 'rail', from: pt(1, 2), to: pt(1, 4), t: 8, duration: 1 };
  g.bay.order = 'belt';
  g.bay.cabinet.collecting = true;
  g.bay.cabinet.openedAt = 7;
  g.ventilation.order = 'tools';
  g.door10.requestCrossing();
  g.equipment.coolMagnet(8);
  g.equipment.bolt = { from: pt(1, 1), to: pt(2, 1), launched: 8, lands: 9 };
  g.radio.call = { at: 9, sender: true, room: true, point: pt(3, 4), radio: true };
  g.patrolGuard.startPursuit(pt(1, 1), .2);
  g.watch!.startPursuit(pt(2, 1), .1, false);
  g.events.record('live');
  g.events.play('radio');
  const before = JSON.stringify(g);

  const f = g.forkForForecast();
  expect(f.time).toBe(8);
  expect(f.player).toMatchObject({ hidden: true, route: [], trail: [], leavingLocker: false });
  expect(f.player.queued).toBeUndefined();
  expect(f.passages.transit).toBeUndefined();
  expect(f.bay.order).toBeUndefined();
  expect(f.ventilation.order).toBeUndefined();
  expect(f.door10.crossingRequested).toBe(false);
  expect(f.bay.cabinet).toMatchObject({ openedAt: 7, collecting: false });
  expect(f.events.audio).toEqual([]);
  expect(f.radio.call).toEqual(g.radio.call);
  expect(f.radio.call).not.toBe(g.radio.call);
  expect(f.equipment.bolt).toEqual(g.equipment.bolt);
  expect(f.equipment.bolt).not.toBe(g.equipment.bolt);
  expect(f.equipment.ready.magnet).toBe(g.equipment.ready.magnet);
  expect(f.guards).toEqual([f.patrolGuard, f.watch]);
  expect(f.guards[0]).toBe(f.patrolGuard);
  expect(f.guards[1]).toBe(f.watch);

  f.watch!.holdContact(true, .2);
  f.patrolGuard.countLostTime(1);
  f.bay.cabinet.empty = true;
  f.equipment.coolMagnet(15);
  f.events.record('future');
  f.loadout.push('blink');
  f.tick(.05);
  expect([...g.events.used]).toEqual(['live']);
  expect(JSON.stringify(g)).toBe(before);
});

it('preserves session options, terminal state and lift progress', () => {
  const g = new Game([], false, { receiving: false, radio: true, capture: true });
  g.lift.board();
  g.advanceFrame(.25);
  const f = g.forkForForecast();
  expect(f.watch).toBeUndefined();
  expect(f.guards).toHaveLength(1);
  expect(f.capture).toBe(false);
  expect(f.linked).toBe(false);
  expect(f.lift.arrival).toBe(g.lift.arrival);
  g.lose('terminal');
  const stopped = g.forkForForecast();
  expect(stopped.outcome).toBe('lost');
  expect(stopped.reason).toBe('terminal');
});

it('requires a forecast policy for each stateful component in the session', () => {
  const policies = new Set<string>([
    ...forecastParticipants, 'watch', // Optional actor, restored only when present.
    'passages', 'theft', // Both requests must start empty.
  ]);
  for (const [name, part] of Object.entries(new Game())) {
    if (!(part instanceof SessionSystem || part instanceof Guard)) continue;
    if (Object.keys(part).length) expect(policies.has(name), name).toBe(true);
  }
});
