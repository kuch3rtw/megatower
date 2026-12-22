import { expect, it } from 'vitest';
import { angle, Game, pt, ray } from '../../../src/pages/shift/game';
import { visibilityDistance } from '../../../src/pages/shift/cone';
import { Motion } from '../../../src/pages/shift/motion';

const origin = (actor: Motion, bone: number) => Array.from(actor.bones.slice(bone * 16 + 12, bone * 16 + 15));
const visible = (actor: Motion, bone: number) => actor.bones[bone * 16 + 15] === 1;

it('keeps the drawn cone on the same side of each obstacle as gameplay visibility', () => {
  const g = new Game();
  for (const quiet of [true, false]) {
    g.quiet = quiet;
    for (const p of [pt(4, 3), pt(2, 4), pt(2, 2), pt(6, 5)]) {
      g.guard = p;
      for (const door of [false, true]) {
        g.open = door;
        for (let i = 0; i < 96; i++) {
          const theta = (Math.PI * i) / 48,
            dx = Math.sin(theta),
            dy = Math.cos(theta);
          const end = visibilityDistance(g, dx, dy);
          for (let distance = 0.06; distance < g.range; distance += 0.15) {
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

it('turns across the angle wrap, plants the supporting foot and holds a paused pose', () => {
  const g = new Game(),
    actor = new Motion(false);
  g.started = true;
  g.facing = Math.PI - 0.05;
  actor.update(g);
  g.time = 0.016;
  g.facing = -Math.PI + 0.05;
  actor.update(g);
  expect(actor.yaw).toBeGreaterThan(Math.PI - 0.05);
  expect(actor.yaw).toBeLessThan(Math.PI + 0.05);
  g.facing = 0;
  g.route = [pt(2, 6)];
  function step(i: number) {
    g.time = i / 60;
    g.pos = pt(2, 1 + i / 60);
    actor.update(g);
    return g.pos.y + origin(actor, 5)[1] * 0.0119;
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
  g.effect = { kind: 'use', p: g.pos, q: pt(2, 4), item: 'case', t: g.time };
  g.parcel = { kind: 'ren' };
  for (let i = 1; i <= 45; i++) {
    g.time = 5 + i / 60;
    actor.update(g);
    expect(visible(actor, 19)).toBe(i / 60 >= 0.49);
  }
  expect(origin(actor, 19)[2]).toBeCloseTo(origin(actor, 11)[2] - 6);
});

it('handles patrol, scanner, noise and alarm without mutating the simulation', () => {
  const g = new Game(),
    watch = new Motion(true);
  g.started = true;
  g.hidden = true;
  let tablet = false;
  for (let i = 0; i < 990; i++) {
    g.tick(1 / 30);
    watch.update(g);
    if (visible(watch, 18)) {
      tablet = true;
      expect(g.index).toBe(3);
    }
    if (!watch.bones.every(Number.isFinite)) throw Error('Non-finite pose');
  }
  expect(tablet).toBe(true);
  g.guard = pt(4, 4);
  g.heading = angle(g.guard, pt(4, 5));
  g.noise(pt(5, 4), 4);
  const initial = watch.bones.slice();
  for (let i = 0; i < 20; i++) {
    g.time += 1 / 60;
    watch.update(g);
  }
  expect(initial).not.toEqual(watch.bones);
  expect(g.heading).toBe(0);
  expect(g.mode).toBe('investigate');
  g.mode = 'aim';
  g.parcel = { kind: 'guard' };
  watch.update(g);
  expect(visible(watch, 17) && visible(watch, 19)).toBe(true);
  g.mode = 'report';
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
    g.quiet = quiet;
    g.wait = 0;
    g.next = pt(3, 7);
    g.route = [pt(3, 7)];
    let minHip = Infinity,
      maxLean = 0,
      maxWidth = 0;
    for (let i = 0; i < 180; i++) {
      g.time = 3 + i / 60;
      const p = pt(3, 1 + (i * (guard ? 1.36 : quiet ? 1.94 : 3.35)) / 60);
      if (guard) g.guard = p;
      else g.pos = p;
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
    g.transit = { id, from: pt(3, 1), to: pt(3, 3), t: g.time, duration: 1, thrown: false };
    for (let frame = 0; frame <= 60; frame++) {
      g.time = g.transit.t + frame / 60;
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
