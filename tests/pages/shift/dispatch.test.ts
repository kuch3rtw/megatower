import { expect, it } from 'vitest';
import { forecastPatrol, Game, pace, pt, receivingDoor } from '../../../src/entities/shift';

function doorChase(fromBay = false) {
  const g = new Game();
  g.started = true;
  const w = g.watch!;
  w.talking = false;
  w.inside = true;
  w.pos = fromBay ? pt(5, 6) : pt(6, 1);
  w.heading = -Math.PI / 2;
  w.wait = g.patrolGuard.wait = 10;
  w.step = fromBay ? 7 : 6;
  g.door10.hasTen = w.passStolen = true;
  g.patrolGuard.pos = fromBay ? pt(2, 3) : pt(4, 1);
  g.patrolGuard.heading = Math.PI / 2;
  g.door10.inside = fromBay;
  g.player.pos = fromBay ? receivingDoor.room : receivingDoor.hall;
  if (fromBay) w.suspicion = .99;
  else g.patrolGuard.suspicion = .99;
  g.tick(.02);
  expect(g.chase.local).toBeDefined();
  return g;
}

it.each([false, true])('calls across the door and physically follows, fromBay=%s', fromBay => {
  const g = doorChase(fromBay);
  const w = g.watch!;
  const lead = fromBay ? w : g.patrolGuard;
  const partner = fromBay ? g.patrolGuard : w;
  g.transfer.approach();
  g.advanceFrame(.35);
  expect(g.door10.inside).toBe(!fromBay);
  expect(g.chase.incoming).toBe(true);
  expect(partner.pursuit).toBeUndefined();
  forecastPatrol(g);
  expect(g.events.audio).not.toContain('dispatch');
  g.advanceFrame(.32);
  expect(partner.pursuit?.backup).toBe(true);
  expect(partner.pursuit?.last).toEqual(fromBay ? pt(5, 1) : pt(3, 6));
  expect(g.events.audio.filter(s => s === 'dispatch')).toHaveLength(1);
  g.advanceFrame(.55);
  expect(lead.pursuit?.crossing).toBeGreaterThan(0);
  expect(g.outcome).toBe('');
  g.advanceFrame(1);
  expect(fromBay ? w.inside : g.patrolGuard.inside).toBe(!fromBay);
  expect(g.chase.detained).toBe(true);
  expect(g.events.audio.filter(s => s === 'dispatch')).toHaveLength(1);
});

it('shouts to a nearby guard without using the radio', () => {
  const g = new Game();
  g.started = true;
  g.player.pos = pt(4, 3);
  g.tick(.01);
  expect(g.patrolGuard.pursuit).toBeDefined();
  expect(g.watch!.pursuit?.backup).toBe(true);
  expect(g.events.audio).not.toContain('dispatch');
});

it('returns through the reader after losing sight in the receiving room', () => {
  const g = doorChase();
  g.transfer.approach();
  g.advanceFrame(.4);
  // Isolate both guards' search and return paths from further sightings.
  g.player.hidden = true;
  g.advanceFrame(1.3);
  expect(g.patrolGuard.inside).toBe(true);
  expect(g.patrolGuard.pursuit?.last).toEqual(receivingDoor.room);
  g.advanceFrame(6);
  expect(g.patrolGuard.inside).toBe(false);
  expect(g.patrolGuard.pursuit).toBeUndefined();
  expect(g.watch?.pursuit).toBeUndefined();
  expect(g.outcome).toBe('');
});

it('lets Ren lose both guards by hiding after a live pursuit back through 10', () => {
  const g = new Game();
  g.started = true;
  g.advanceFrame(12 * pace);
  g.player.quiet = false;
  g.door10.inside = true;
  g.player.pos = receivingDoor.room;
  for (let i = 0; i < 1800 && !g.chase.local; i++) g.tick(1 / 60);
  expect(g.watch?.pursuit).toBeDefined();
  expect(g.door10.inside).toBe(true);
  g.transfer.approach();
  g.advanceFrame(.35);
  expect(g.chase.incoming).toBe(true);
  g.advanceFrame(g.door10.duration * (1 - g.door10.progress));
  g.actions.interact('tunnel');
  for (let i = 0; i < 120 && !g.passages.transit; i++) g.tick(1 / 60);
  g.passages.holdTunnel();
  g.advanceFrame(2);
  expect(g.watch?.inside).toBe(false);
  expect(g.passages.waitingInside).toBe(true);
  g.advanceFrame(5);
  expect(g.chase.local).toBeUndefined();
  expect(g.outcome).toBe('');
  expect(g.passages.leaveTunnel()).toBe(true);
});

it('does not follow a crossing that neither guard could see', () => {
  const g = doorChase();
  g.patrolGuard.heading = -Math.PI / 2;
  g.transfer.approach();
  g.advanceFrame(.4);
  expect(g.door10.inside).toBe(true);
  expect(g.chase.incoming).toBeFalsy();
  g.advanceFrame(2);
  expect(g.patrolGuard.inside).toBe(false);
  expect(g.patrolGuard.pursuit?.last).toEqual(receivingDoor.hall);
});
