import { expect, it, vi } from 'vitest';
import { Game, fixed, receivingDoor, relay } from '../../../src/entities/shift';
import { SessionLifecycle } from '../../../src/entities/shift/model/session/lifecycle';

it('splits a frame across lift arrival and mission time, stopping at a terminal step', () => {
  class Clock extends SessionLifecycle {
    lift = {
      ascending: true, departing: false,
      step: vi.fn(() => { this.lift.ascending = false; }),
    };
    protected simulate(before: number, dt: number) {
      expect(before).toBe(0);
      expect(dt).toBe(1 / 60);
      this.lose('caught');
    }
  }
  const clock = new Clock();
  clock.advanceFrame(1);
  expect(clock.lift.step).not.toHaveBeenCalled();
  clock.start();
  clock.advanceFrame(1);
  expect(clock.lift.step).toHaveBeenCalledOnce();
  expect(clock.time).toBe(1 / 60);
  expect(clock.locked).toBe(true);
  clock.tick(1);
  expect(clock.time).toBe(1 / 60);
});

it.each(['alarm', 'patrol', 'watch'])('ends the simulation immediately after %s', phase => {
  const g = new Game();
  g.start();
  const alarm = vi.spyOn(g.security, 'resolveAlarm');
  const patrol = vi.spyOn(g.response, 'react');
  const watch = vi.spyOn(g.watch!, 'tick');
  const orders = vi.spyOn(g.bay, 'resolveOrders');
  const radio = vi.spyOn(g.radio, 'deliverCall');
  const end = () => g.lose(phase);
  if (phase === 'alarm') alarm.mockImplementation(end);
  if (phase === 'patrol') patrol.mockImplementation(end);
  if (phase === 'watch') watch.mockImplementation(end);
  g.tick(.01);
  expect(g.reason).toBe(phase);
  expect(patrol).toHaveBeenCalledTimes(phase === 'alarm' ? 0 : 1);
  expect(watch).toHaveBeenCalledTimes(phase === 'watch' ? 1 : 0);
  expect(orders).not.toHaveBeenCalled();
  expect(radio).not.toHaveBeenCalled();
});

it('applies practice setup once and respects unavailable scenarios', () => {
  const unstaffed = new Game([], false, { staffed: false });
  unstaffed.startBayPractice();
  unstaffed.startDescentPractice();
  unstaffed.startVentPractice();
  expect(unstaffed.started).toBe(false);

  const delivery = new Game([], false, { cargoInBay: true });
  delivery.startVentPractice();
  expect(delivery.started).toBe(false);
  delivery.startBayPractice();
  delivery.startDescentPractice();
  expect(delivery.player.pos).toEqual(receivingDoor.room);
  expect(delivery.door10.hasTen).toBe(true);

  const descent = new Game();
  descent.startDescentPractice();
  expect(descent.player.trail).toEqual([fixed.service]);
  const vent = new Game();
  vent.startVentPractice();
  expect(vent.player.pos).toEqual(relay.exit);
  expect(vent.ventilation.ductKnown).toBe(true);
});
