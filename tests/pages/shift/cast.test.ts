import { expect, it } from 'vitest';
import { fixed, Game, pt } from '../../../src/entities/shift';
import { choosePose, frameFor } from '../../../src/pages/shift/cast';
import ren from '../../../art/shift/ren.json';
import guard from '../../../art/shift/guard.json';

it('maps world directions to the dimetric views and clamps the last action frame', () => {
  expect(frameFor([ren.walk, 0], 0)).toEqual(ren.walk.frames[0]);
  expect(frameFor([ren.walk, 0], -Math.PI / 2)).toEqual(ren.walk.frames[3]);
  expect(frameFor([guard.aim, 0], Math.PI / 4)).toEqual(guard.aim.frames[1]);
  expect(frameFor([ren.vault, 1], Math.PI * 2)).toEqual(ren.vault.frames.at(-4));
  for (const atlas of [ren, guard]) {
    for (const strip of Object.values(atlas)) {
      expect(strip.frames.length % strip.views).toBe(0);
      for (const [x, y, w, h, dx, dy, index] of strip.frames) {
        if (
          x < 0 ||
          y < 0 ||
          w <= 0 ||
          h <= 0 ||
          x + w > 2048 ||
          y + h > 2048 ||
          dx < -176 ||
          dy < -302 ||
          !Number.isInteger(index)
        )
          throw Error('Invalid frame');
      }
    }
  }
});
it('keeps the case with its owner on the floor, on patrol and in the crawlway', () => {
  // Isolate the pose from the partner's reaction to a noisy landing.
  const g = new Game([], false, { staffed: false });
  g.started = true;
  g.player.pos = pt(7, 4);
  g.patrolGuard.pos = pt(1, 2);
  g.patrolGuard.wait = 10;
  g.player.quiet = true;
  g.cargo.parcel = { kind: 'ren' };
  expect(choosePose(g, false)[0]).toBe(ren.lowhold);
  g.actions.interact('tunnel');
  g.passages.holdTunnel();
  g.advanceFrame(2);
  expect(g.passages.waitingInside).toBe(true);
  const held = choosePose(g, false);
  expect(held[0]).toBe(ren.slide);
  g.advanceFrame(1.3);
  expect(choosePose(g, false)[1]).toBeCloseTo(held[1]);
  g.passages.leaveTunnel();
  g.advanceFrame(2);
  g.cargo.drop();
  expect(choosePose(g, false)[0]).toBe(ren.floor);
  g.cargo.parcel = { kind: 'guard' };
  expect(choosePose(g, true)[0]).toBe(guard.hold);
  g.patrolGuard.wait = 0;
  g.patrol.next = pt(2, 2);
  expect(choosePose(g, true)[0]).toBe(guard.haul);
});
it('switches from throw to vault and from patrol to aim and report', () => {
  // Isolate the pose from the partner's reaction to a noisy landing.
  const g = new Game([], false, { staffed: false });
  g.started = true;
  g.player.pos = pt(3, 1);
  g.patrolGuard.pos = pt(1, 6);
  g.patrolGuard.wait = 8;
  g.cargo.parcel = { kind: 'ren' };
  g.actions.interact('rail');
  expect(choosePose(g, false)[0]).toBe(ren.toss);
  g.advanceFrame(1.6);
  expect(choosePose(g, false)[0]).toBe(ren.vault);
  g.patrol.mode = 'aim';
  expect(choosePose(g, true)[0]).toBe(guard.aim);
  g.patrol.mode = 'report';
  expect(choosePose(g, true)[0]).toBe(guard.radio);
});
it('keeps one hand on the cargo while operating equipment or reporting', () => {
  const g = new Game();
  g.cargo.parcel = { kind: 'ren' };
  g.events.effect = { kind: 'use', item: 'light', p: g.player.pos, q: pt(7, 0), t: g.time };
  expect(choosePose(g, false)[0]).toBe(ren.loadedpanel);
  g.events.effect.item = 'cart';
  expect(choosePose(g, false)[0]).toBe(ren.loadedpush);
  g.cargo.parcel = { kind: 'guard' };
  g.patrol.mode = 'report';
  expect(choosePose(g, true)[0]).toBe(guard.loadedradio);
  g.patrol.mode = 'aim';
  expect(choosePose(g, true)[0]).toBe(guard.loadedaim);
});
it('switches to the carried case exactly as its pickup animation finishes, even when moving', () => {
  const g = new Game();
  g.cargo.parcel = { kind: 'ren' };
  g.player.route.push(pt(3, 1));
  for (const kind of ['use', 'magnet'] as const) {
    g.events.effect = { kind, item: 'case', p: g.player.pos, q: fixed.case, t: 0 };
    const end = kind === 'magnet' ? 0.46 : 0.49;
    g.time = end - 0.01;
    expect(choosePose(g, false)[0]).toBe(ren.grab);
    g.time = end;
    expect(choosePose(g, false)[0]).toBe(ren.haul);
  }
});
it('shows the radio pose only during the call before interception', () => {
  const g = new Game();
  g.patrol.assign('intercept', pt(6, 6), 0.4);
  g.patrol.next = pt(4, 4);
  expect(choosePose(g, true)[0]).toBe(guard.radio);
  g.patrolGuard.wait = 0;
  expect(choosePose(g, true)[0]).toBe(guard.walk);
});

it('advances the B1 sprite stride along either axis in both directions', () => {
  const g = new Game();
  g.startVentPractice();
  for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
    g.player.route = [pt(7,3)];
    for (const t of [.2,.5,.8]) {
      g.player.pos = pt(7-dx*(1-t),3-dy*(1-t));
      expect(choosePose(g,false)[1]).toBeCloseTo(t);
    }
  }
});
