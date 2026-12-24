import { expect, it } from 'vitest';
import { angle, Game, pt, ray } from '../../../src/entities/shift';
import { visibilityDistance } from '../../../src/pages/shift/cone';
import { Motion } from '../../../src/pages/shift/motion';

const origin = (actor: Motion, bone: number) => Array.from(actor.bones.slice(bone * 16 + 12, bone * 16 + 15));
const visible = (actor: Motion, bone: number) => actor.bones[bone * 16 + 15] === 1;

it('keeps the drawn cone on the same side of each obstacle as gameplay visibility', () => {
  const g = new Game();
  for (const quiet of [true, false]) {
    g.player.quiet = quiet;
    for (const p of [pt(4, 3), pt(2, 4), pt(2, 2), pt(6, 5)]) {
      g.patrolGuard.pos = p;
      for (const door of [false, true]) {
        g.vault.open = door;
        for (let i = 0; i < 96; i++) {
          const theta = (Math.PI * i) / 48,
            dx = Math.sin(theta),
            dy = Math.cos(theta);
          const end = visibilityDistance(g, dx, dy);
          for (let distance = 0.06; distance < g.vision.range; distance += 0.15) {
            const q = pt(p.x + dx * distance, p.y + dy * distance);
            if (q.x < 0.49 || q.x > 7.5 || q.y < 0.46 || q.y > 7.5) break;
            if (end > distance !== ray(g, p, q, undefined, true))
              throw Error(JSON.stringify({ p, q, end, distance, door }));
          }
        }
      }
    }
  }
});

it('keeps the visor aligned with the sight cone through patrol turns and distractions', () => {
  const g = new Game(),
    guard = new Motion(true);
  g.started = true;
  let worst = 0;
  for (let frame = 0; frame < 33 * 60; frame++) {
    g.tick(1 / 60);
    guard.update(g);
    // The shader rotates the head's local +Y by the actor's world yaw.
    const forward = 2 * 16 + 4;
    const yaw = guard.yaw + Math.atan2(guard.bones[forward], guard.bones[forward + 1]);
    const error = yaw - g.patrolGuard.heading;
    worst = Math.max(worst, Math.abs(Math.atan2(Math.sin(error), Math.cos(error))));
  }
  expect(worst).toBeLessThan(0.001);
});

it('turns across the angle wrap, plants the supporting foot and holds a paused pose', () => {
  const g = new Game(),
    actor = new Motion(false);
  g.started = true;
  g.player.facing = Math.PI - 0.05;
  actor.update(g);
  g.time = 0.016;
  g.player.facing = -Math.PI + 0.05;
  actor.update(g);
  expect(actor.yaw).toBeGreaterThan(Math.PI - 0.05);
  expect(actor.yaw).toBeLessThan(Math.PI + 0.05);
  g.player.facing = 0;
  g.player.route = [pt(2, 6)];
  function step(i: number) {
    g.time = i / 60;
    g.player.pos = pt(2, 1 + i / 60);
    actor.update(g);
    return g.player.pos.y + origin(actor, 5)[1] * 0.0119;
  }
  for (let i = 2; i < 26; i++) step(i);
  const a = step(26),
    b = step(27);
  expect(a).toBeCloseTo(b, 3);
  const frozen = actor.bones.slice();
  actor.update(g);
  expect(actor.bones).toEqual(frozen);
});

it('plays an idle gesture with fixed feet and keeps K-17 on the wrist after pickup', () => {
  const g = new Game(),
    actor = new Motion(false);
  g.started = true;
  actor.update(g);
  const foot = origin(actor, 5),
    hand = origin(actor, 11);
  for (let i = 1; i <= 150; i++) {
    g.time = i / 30;
    actor.update(g);
  }
  expect(origin(actor, 5)).toEqual(foot);
  expect(origin(actor, 11)[2]).toBeGreaterThan(hand[2] + 20);
  g.events.effect = { kind: 'use', p: g.player.pos, q: pt(2, 4), item: 'case', t: g.time };
  g.cargo.parcel = { kind: 'ren' };
  for (let i = 1; i <= 45; i++) {
    g.time = 5 + i / 60;
    actor.update(g);
    expect(visible(actor, 19)).toBe(i / 60 >= 0.49);
  }
  expect(origin(actor, 19)[2]).toBeCloseTo(origin(actor, 11)[2] - 6);
});

it('moves the guard’s badge from the belt to the reader and removes it after theft', () => {
  const g = new Game();
  const guard = new Motion(true);
  g.started = true;
  g.patrolGuard.pos = pt(2, 3);
  g.patrolGuard.step = 1;
  g.patrolGuard.heading = Math.PI;
  g.patrolGuard.wait = 2;
  guard.update(g);
  expect(g.reader.cardCheck).toBe(1);
  expect(origin(guard, 25)[2]).toBeGreaterThan(origin(guard, 0)[2] + 35);
  g.patrolGuard.wait = 1;
  g.time++;
  guard.update(g);
  expect(visible(guard, 25)).toBe(true);
  expect(origin(guard, 25)[2]).toBeCloseTo(origin(guard, 0)[2] + 4);
  g.player.pos = pt(2, 4);
  g.player.quiet = true;
  g.theft.request();
  expect(g.vault.hasCard).toBe(true);
  guard.update(g);
  expect(visible(guard, 25)).toBe(false);
});

it('handles patrol, scanner, noise and alarm without mutating the simulation', () => {
  const g = new Game(),
    watch = new Motion(true);
  g.started = true;
  g.player.hidden = true;
  let tablet = false;
  for (let i = 0; i < 990; i++) {
    g.tick(1 / 30);
    watch.update(g);
    if (visible(watch, 18)) {
      tablet = true;
      expect(g.patrolGuard.step).toBe(3);
    }
    if (!watch.bones.every(Number.isFinite)) throw Error('Non-finite pose');
  }
  expect(tablet).toBe(true);
  g.patrolGuard.pos = pt(4, 4);
  g.patrolGuard.heading = angle(g.patrolGuard.pos, pt(4, 5));
  g.events.noise(pt(5, 4), 4);
  const initial = watch.bones.slice();
  for (let i = 0; i < 20; i++) {
    g.time += 1 / 60;
    watch.update(g);
  }
  expect(initial).not.toEqual(watch.bones);
  expect(g.patrolGuard.heading).toBe(0);
  expect(g.patrol.mode).toBe('investigate');
  g.patrol.mode = 'aim';
  g.cargo.parcel = { kind: 'guard' };
  watch.update(g);
  expect(visible(watch, 17) && visible(watch, 19)).toBe(true);
  g.patrol.mode = 'report';
  watch.update(g);
  expect(visible(watch, 17)).toBe(false);
  expect(visible(watch, 19)).toBe(true);
});

it('keeps a planted foot with a high walking stance and a distinct crouch', () => {
  for (const [guard, quiet] of [
    [true, false],
    [false, false],
    [false, true],
  ]) {
    const g = new Game(),
      actor = new Motion(guard);
    g.started = true;
    g.player.quiet = quiet;
    g.patrolGuard.wait = 0;
    g.patrol.next = pt(3, 7);
    g.player.route = [pt(3, 7)];
    let minHip = Infinity,
      maxLean = 0,
      maxWidth = 0;
    for (let i = 0; i < 180; i++) {
      g.time = 3 + i / 60;
      const p = pt(3, 1 + (i * (guard ? 1.36 : quiet ? 1.94 : 3.35)) / 60);
      if (guard) g.patrolGuard.pos = p;
      else g.player.pos = p;
      actor.update(g);
      if (i < 45) continue;
      minHip = Math.min(minHip, origin(actor, 0)[2]);
      maxLean = Math.max(maxLean, Math.abs(actor.bones[16 + 9]));
      maxWidth = Math.max(maxWidth, origin(actor, 8)[0] - origin(actor, 5)[0]);
      const planted = [5, 8].some((id) => Math.abs(origin(actor, id)[2] - 11.5) < 0.01);
      if (!planted) throw Error('Missing ground contact');
    }
    if (quiet) {
      expect(minHip).toBeGreaterThan(46);
      expect(minHip).toBeLessThan(56);
      expect(maxLean).toBeGreaterThan(0.56);
      expect(maxLean).toBeLessThan(0.75);
    } else {
      expect(minHip).toBeGreaterThan(83);
      expect(maxLean).toBeLessThan(0.25);
    }
    expect(maxWidth).toBeLessThan(24);
  }
});

it('anchors the scarf to the back of the jacket through both crossings', () => {
  const g = new Game(),
    actor = new Motion(false);
  g.started = true;
  for (const id of ['rail', 'tunnel'] as const) {
    g.passages.transit = { id, from: pt(3, 1), to: pt(3, 3), t: g.time, duration: 1, thrown: false };
    for (let frame = 0; frame <= 60; frame++) {
      g.time = g.passages.transit.t + frame / 60;
      actor.update(g);
      for (const bone of [15, 16]) {
        const offset = origin(actor, bone).map((v, i) => v - actor.bones[28 + i]);
        const local = [16, 20, 24].map((axis) =>
          offset.reduce((sum, v, i) => sum + v * actor.bones[axis + i], 0),
        );
        expect(local[0]).toBeCloseTo(bone === 15 ? 8 : 5);
        expect(local[1]).toBeCloseTo(-12);
        expect(local[2]).toBeCloseTo(56);
        // A tail extends along its negative Z axis, the back along negative torso Y.
        const tail = actor.bones.subarray(bone * 16 + 8, bone * 16 + 11);
        expect(tail.reduce((dot, v, i) => dot + v * actor.bones[20 + i], 0)).toBeGreaterThan(0);
      }
    }
  }
});

it('braces for an audible distraction without replaying it on a distant pulse', () => {
  const g = new Game([], false, { staffed: false }),
    guard = new Motion(true);
  g.started = true;
  g.patrolGuard.pos = pt(5, 4);
  guard.update(g);
  expect(g.events.noise(pt(6, 5), 5)).toBe(true);
  const height = origin(guard, 0)[2];
  for (let i = 1; i <= 48; i++) {
    g.time = i / 60;
    guard.update(g);
    if (i === 12) {
      expect(origin(guard, 0)[2]).toBeLessThan(height - 6);
      expect(origin(guard, 14)[1]).toBeGreaterThan(32);
      expect(origin(guard, 14)[2]).toBeLessThan(origin(guard, 2)[2]);
    }
  }
  expect(g.events.noise(pt(1, 1), 1)).toBe(false);
  expect(g.patrolGuard.heardAt).toBe(0);
  expect(g.events.pulse?.t).toBe(g.time);
  for (let i = 49; i <= 64; i++) {
    g.time = i / 60;
    guard.update(g);
  }
  expect(origin(guard, 0)[2]).toBeCloseTo(height, 0);
  expect(origin(guard, 14)[1]).toBeLessThan(25);
});

it('touches the headset during the short dispatch, then releases it on the move', () => {
  const g = new Game([], false, { staffed: false }),
    guard = new Motion(true);
  g.started = true;
  g.player.pos = pt(1, 1);
  g.patrolGuard.pos = pt(5, 4);
  g.cargo.parcel = { kind: 'ren' };
  g.security.diagnosticLeft = 1 / 60;
  guard.update(g);
  let contact = 0;
  for (let i = 0; i < 60; i++) {
    g.tick(1 / 60);
    guard.update(g);
    if (g.patrol.onRadio && origin(guard, 14)[2] > origin(guard, 2)[2] + 8) contact++;
    const forward = 2 * 16 + 4;
    const yaw = guard.yaw + Math.atan2(guard.bones[forward], guard.bones[forward + 1]);
    expect(Math.cos(yaw - g.patrolGuard.heading)).toBeCloseTo(1, 5);
  }
  expect(contact).toBeGreaterThan(8);
  expect(g.patrol.onRadio).toBe(false);
  expect(g.patrol.mode).toBe('intercept');
  expect(origin(guard, 14)[2]).toBeLessThan(120);
});

it.each([false, true])(
  'settles under the rack through the entire hidden interval and reverses (cargo %s)',
  (loaded) => {
    const g = new Game(),
      ren = new Motion(false);
    g.started = true;
    g.patrolGuard.pos = pt(2, 3);
    g.patrolGuard.wait = 20;
    g.player.pos = pt(7, 4);
    g.time = 3;
    g.player.quiet = loaded;
    if (loaded) g.cargo.parcel = { kind: 'ren' };
    ren.update(g);
    g.actions.interact('tunnel');
    g.passages.holdTunnel();
    let reversed = false;
    for (let i = 0; i < 240 && g.passages.transit; i++) {
      g.tick(1 / 60);
      ren.update(g);
      if (g.passages.progress >= 0.18 && g.passages.progress <= 0.82) {
        expect(origin(ren, 0)[2]).toBeCloseTo(28);
        expect(origin(ren, 2)[2]).toBeLessThan(46);
        expect(Math.min(origin(ren, 4)[2], origin(ren, 7)[2])).toBeGreaterThan(0);
      }
      expect(visible(ren, 19)).toBe(loaded);
      if (g.passages.waitingInside) {
        const pose = ren.bones.slice();
        ren.update(g);
        expect(ren.bones).toEqual(pose);
        expect(g.passages.leaveTunnel(true)).toBe(true);
        reversed = true;
      }
    }
    expect(reversed).toBe(true);
    expect(g.passages.transit).toBeUndefined();
    expect(g.player.pos).toEqual(pt(7, 4));
    expect(origin(ren, 0)[2]).toBeGreaterThan(49);
  },
);
