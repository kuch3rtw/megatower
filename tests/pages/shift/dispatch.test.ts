import { expect, it } from 'vitest';
import { Game, pace, pt, receivingDoor } from '../../../src/pages/shift/game';

function doorChase(fromBay = false) {
  const g = new Game();
  g.started = true;
  const w = g.watch!;
  w.talking = false;
  w.inside = true;
  w.pos = fromBay ? pt(5, 6) : pt(6, 1);
  w.heading = -Math.PI / 2;
  w.wait = g.wait = 10;
  w.step = fromBay ? 7 : 6;
  g.hasTen = w.passStolen = true;
  g.guard = fromBay ? pt(2, 3) : pt(4, 1);
  g.heading = Math.PI / 2;
  g.inReceiving = fromBay;
  g.pos = fromBay ? receivingDoor.room : receivingDoor.hall;
  if (fromBay) w.suspicion = .99;
  else g.detected = .99;
  g.tick(.02);
  expect(g.localChase).toBeDefined();
  return g;
}

it.each([false, true])('calls across the door and physically follows, fromBay=%s', fromBay => {
  const g = doorChase(fromBay);
  const w = g.watch!;
  const lead = fromBay ? w : g;
  const partner = fromBay ? g : w;
  g.approachReceiving();
  g.advanceFrame(.35);
  expect(g.inReceiving).toBe(!fromBay);
  expect(g.incoming).toBe(true);
  expect(partner.pursuit).toBeUndefined();
  g.forecast();
  expect(g.audio).not.toContain('dispatch');
  g.advanceFrame(.32);
  expect(partner.pursuit?.backup).toBe(true);
  expect(partner.pursuit?.last).toEqual(fromBay ? pt(5, 1) : pt(3, 6));
  expect(g.audio.filter(s => s === 'dispatch')).toHaveLength(1);
  g.advanceFrame(.55);
  expect(lead.pursuit?.crossing).toBeGreaterThan(0);
  expect(g.outcome).toBe('');
  g.advanceFrame(1);
  expect(fromBay ? w.inside : g.guardInside).toBe(!fromBay);
  expect(g.detained).toBe(true);
  expect(g.audio.filter(s => s === 'dispatch')).toHaveLength(1);
});

it('shouts to a nearby guard without using the radio', () => {
  const g = new Game();
  g.started = true;
  g.pos = pt(4, 3);
  g.tick(.01);
  expect(g.pursuit).toBeDefined();
  expect(g.watch!.pursuit?.backup).toBe(true);
  expect(g.audio).not.toContain('dispatch');
});

it('returns through the reader after losing sight in the receiving room', () => {
  const g = doorChase();
  g.approachReceiving();
  g.advanceFrame(.4);
  // Isolate both guards' search and return paths from further sightings.
  g.hidden = true;
  g.advanceFrame(1.3);
  expect(g.guardInside).toBe(true);
  expect(g.pursuit?.last).toEqual(receivingDoor.room);
  g.advanceFrame(6);
  expect(g.guardInside).toBe(false);
  expect(g.pursuit).toBeUndefined();
  expect(g.watch?.pursuit).toBeUndefined();
  expect(g.outcome).toBe('');
});

it('lets Ren lose both guards by hiding after a live pursuit back through 10', () => {
  const g = new Game();
  g.started = true;
  g.advanceFrame(12 * pace);
  g.inReceiving = true;
  g.pos = receivingDoor.room;
  for (let i = 0; i < 1800 && !g.localChase; i++) g.tick(1 / 60);
  expect(g.watch?.pursuit).toBeDefined();
  expect(g.inReceiving).toBe(true);
  g.approachReceiving();
  g.advanceFrame(.35);
  expect(g.incoming).toBe(true);
  g.advanceFrame(g.doorDuration * (1 - g.doorProgress));
  g.interact('tunnel');
  g.advanceFrame(1);
  g.holdTunnel();
  g.advanceFrame(2);
  expect(g.watch?.inside).toBe(false);
  expect(g.waitingInside).toBe(true);
  g.advanceFrame(5);
  expect(g.localChase).toBeUndefined();
  expect(g.outcome).toBe('');
  expect(g.leaveTunnel()).toBe(true);
});

it('does not follow a crossing that neither guard could see', () => {
  const g = doorChase();
  g.heading = -Math.PI / 2;
  g.approachReceiving();
  g.advanceFrame(.4);
  expect(g.inReceiving).toBe(true);
  expect(g.incoming).toBeFalsy();
  g.advanceFrame(2);
  expect(g.guardInside).toBe(false);
  expect(g.pursuit?.last).toEqual(receivingDoor.hall);
});
