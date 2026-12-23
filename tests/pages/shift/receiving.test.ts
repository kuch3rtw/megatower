import { expect, it } from 'vitest';
import { doorOpacity, openPassage } from '../../../src/pages/shift/occlusion';
import { project } from '../../../src/pages/shift/projection';
import { Game, pt, portal, bayFootprint, receivingDoor, receivingFloor, receivingOrigin } from '../../../src/pages/shift/game';

function start(receiving = true) {
  const g = new Game([], false, { receiving, staffed: false });
  g.started = true;
  g.quiet = true;
  return g;
}

function enter() {
  const g = start();
  g.advanceFrame(3);
  g.approachReceiving();
  g.advanceFrame(4.6);
  g.advanceFrame(g.doorDuration * (1 - g.doorProgress));
  expect(g.inReceiving).toBe(true);
  expect(g.pos).toEqual(pt(2, 6));
  expect(g.seen).toBe(0);
  return g;
}

it('crosses the recessed doorway without rotating the floor plan', () => {
  const g = enter();
  const inside = pt(g.pos.x + receivingOrigin.x, g.pos.y + receivingOrigin.y);
  expect(inside).toEqual(pt(receivingDoor.hall.x, receivingDoor.hall.y - 2));
  expect(g.facing).toBe(Math.PI);
  expect(g.route).toEqual([]);
  while (!g.outcome && g.thresholdWatched && g.time < 25) g.advanceFrame(.1);
  g.approachReceiving();
  g.advanceFrame(0.1);
  expect(g.pos).toEqual(pt(inside.x, inside.y + 2));
  expect(g.facing).toBe(0);
});

it('keeps the original warehouse isolated and requires an explicit door order', () => {
  const original = start(false);
  original.approachReceiving();
  expect(original.route).toEqual([]);
  const g = start();
  g.advanceFrame(3);
  g.approachReceiving();
  g.advanceFrame(0.25);
  g.stop();
  expect(g.crossingRequested).toBe(false);
  g.go(receivingDoor.hall);
  g.advanceFrame(4);
  expect(g.pos).toEqual(receivingDoor.hall);
  expect(g.inReceiving).toBe(false);
});

it('keeps the patrol on the same clock through four round trips', () => {
  const g = start(), control = start(false);
  function wait(seconds: number) {
    for (const game of [g, control]) game.advanceFrame(seconds);
    expect([g.guard, g.heading, g.index, g.wait, g.mode]).toEqual([
      control.guard, control.heading, control.index, control.wait, control.mode,
    ]);
  }
  wait(3);
  g.approachReceiving();
  wait(4.6);
  wait(g.doorDuration * (1 - g.doorProgress));
  for (let i = 0; i < 4; i++) {
    expect(g.inReceiving).toBe(true);
    if (i === 3) wait(26);
    for (let j = 0; j < 80 && g.thresholdWatched; j++) wait(0.2);
    g.approachReceiving();
    wait(0.05);
    if (g.inReceiving && g.thresholdWatched) {
      while (!g.outcome && g.thresholdWatched && g.time < 80) wait(0.1);
      g.approachReceiving();
      wait(0.05);
    }
    expect(g.inReceiving).toBe(false);
    expect(g.pos).toEqual(receivingDoor.hall);
    g.approachReceiving();
    expect(g.crossingRequested).toBe(false);
    wait(g.doorDuration);
    if (i !== 3) {
      g.approachReceiving();
      wait(g.doorDuration + 0.05);
    }
  }
  expect(g.outcome).toBe('');
  expect(g.returnedFromReceiving).toBe(true);
});

it('keeps footsteps and interactions inside the receiving room', () => {
  const g = enter();
  g.quiet = false;
  expect(g.go(pt(3, 3))).toBe(false);
  expect(g.go(pt(6, 6))).toBe(true);
  expect(g.route.every(receivingFloor)).toBe(true);
  g.interact('light');
  g.advanceFrame(4);
  expect(g.pos).toEqual(pt(6, 6));
  expect(g.power).toBe(true);
  expect(g.mode).toBe('patrol');
  expect(g.seen).toBe(0);
  expect(g.parcel.kind).toBe('home');
});

it('rechecks the exit at arrival and waits for another tap after danger passes', () => {
  const g = enter();
  g.go(pt(2, 5));
  g.advanceFrame(0.6);
  g.guard = pt(5, 1);
  g.wait = 2;
  g.approachReceiving();
  g.advanceFrame(0.7);
  expect(g.inReceiving).toBe(true);
  expect(g.crossingRequested).toBe(false);
  g.advanceFrame(10);
  expect(g.inReceiving).toBe(true);
});

it('keeps warehouse changes and an ongoing investigation across the door', () => {
  const g = start();
  g.pos = receivingDoor.hall;
  g.power = false;
  g.open = true;
  g.cart = pt(4, 5);
  g.assign('investigate', pt(1, 6), 2);
  g.approachReceiving();
  g.advanceFrame(0.4);
  expect(g.inReceiving).toBe(true);
  expect(g.mode).toBe('investigate');
  g.advanceFrame(1.7);
  expect(g.thresholdWatched).toBe(true);
  g.approachReceiving();
  g.advanceFrame(0.5);
  expect(g.inReceiving).toBe(true);
  expect(g.thresholdWatched).toBe(false);
  g.approachReceiving();
  g.advanceFrame(0.6);
  expect(g.inReceiving).toBe(false);
  expect([g.power, g.open, g.cart]).toEqual([false, true, pt(4, 5)]);
});

it('resolves a capture at the threshold before allowing a transition', () => {
  const g = start();
  g.guard = g.pos = receivingDoor.hall;
  g.approachReceiving();
  g.advanceFrame(0.1);
  expect(g.outcome).toBe('lost');
  expect(g.inReceiving).toBe(false);
});

it('clears only the slanted opening in the actor depth pass and keeps the foreground intact', () => {
  const { u, v } = project({ ...portal, z: 1.2 });
  const width = 400, height = 400;
  const pixels = new Uint8ClampedArray(width * height).fill(96);
  const pass = openPassage({ u: u - 200, v: v - 200, width, height, pixels }, portal);
  const at = (x: number, y: number) => pass.pixels[(200 + y) * width + 200 + x];
  expect(at(0, 0)).toBe(255);
  expect(at(36, 149)).toBe(255);
  expect(at(-36, 149)).toBe(96);
  expect(at(54, 0)).toBe(96);
  expect(at(-92, 130)).toBe(96);
  expect(pixels[200 * width + 200]).toBe(96);
});

it('keeps the full door visible and fades it only when it overlaps Ren from the front', () => {
  const sill = pt(2, portal.y - receivingOrigin.y);
  for (const quiet of [true, false]) {
    const near = doorOpacity(pt(2, 7), sill, quiet);
    expect(near).toBeGreaterThan(0.5);
    expect(near).toBeLessThan(1);
    expect(doorOpacity(pt(3, 7), sill, quiet)).toBe(1);
    expect(doorOpacity(pt(2, 3), sill, quiet)).toBe(1);
    expect(doorOpacity(receivingDoor.hall, pt(6, 0.5), quiet)).toBe(1);
  }
});

it('moves the rendered feet continuously across the same world sill in both directions', () => {
  const g = start();
  g.advanceFrame(3);
  g.pos = receivingDoor.hall;
  for (const direction of [-1, 1]) {
    g.approachReceiving();
    g.tick(1 / 60);
    const worldY = () => g.doorwayPosition.y + (g.inReceiving ? receivingOrigin.y : 0);
    expect(worldY()).toBe(direction < 0 ? 1 : -1);
    expect(g.doorDuration).toBeGreaterThanOrEqual(2 / 2.1);
    g.advanceFrame(g.doorDuration / 4);
    expect(g.doorBlend).toBeLessThan(g.doorProgress);
    expect(worldY()).toBeCloseTo(-direction / 2);
    g.advanceFrame(g.doorDuration / 4);
    expect(worldY()).toBeCloseTo(0);
    expect(g.doorBlend).toBeCloseTo(.5);
    g.advanceFrame(g.doorDuration / 4);
    expect(g.doorBlend).toBeGreaterThan(g.doorProgress);
    g.advanceFrame(g.doorDuration / 4);
    expect(worldY()).toBe(direction < 0 ? -1 : 1);
  }
});

it('connects both wings to door 10 and keeps walking routes on the deck', () => {
  const g = new Game();
  g.started = g.inReceiving = true;
  g.pos = receivingDoor.room;
  let cells = 0;
  for (let x = -2; x <= 6; x++) for (let y = -2; y <= 6; y++) {
    const p = pt(x, y);
    if (!receivingFloor(p)) continue;
    cells++;
    expect(g.go(p)).toBe(true);
    expect(g.route.every(receivingFloor)).toBe(true);
    g.stop();
  }
  expect(cells).toBe(47);
  // Neither a path to the rear aisle nor a blink may pass through the cabinet.
  expect(g.go(pt(1,0))).toBe(false);
  g.pos = pt(1,1);
  expect(g.baySight(g.pos,pt(1,-1))).toBe(false);
  expect(g.canBlink(pt(1,-1))).toBe(false);
  expect(g.go(pt(1,-1))).toBe(true);
  expect(g.route).not.toContainEqual(pt(1,0));
  g.stop();
  g.pos = receivingDoor.room;
  g.collectSpare();
  expect(g.route).toContainEqual(pt(0, 4));
  expect(g.route).toContainEqual(pt(0, 3));
});

it('blocks sight and blink across the service stack, parcel cage and recessed corner', () => {
  const g = new Game(['blink']);
  g.started = g.inReceiving = g.watch!.inside = true;
  for (const [from,to] of [
    [pt(-2, 2), pt(0, 2)], [pt(4, -1), pt(1, -1)], [pt(0, 1), pt(1, -1)],
  ]) {
    g.pos = g.watch!.pos = from;
    expect(g.watch!.line(g, to)).toBe(false);
    expect(g.canBlink(to)).toBe(false);
    expect(g.go(to)).toBe(true);
    g.stop();
  }
  g.pos = pt(0, 4);
  expect(g.canBlink(pt(0, 1))).toBe(true);
});

it('fits the warehouse slab including its service cabinets along the entire stepped seam', () => {
  for (let x = 2; x <= 7; x++) {
    // The warehouse has a full row of cabinets behind the playable vault.
    const wall = x <= 3 ? -3.5 : -.5;
    const at = (y: number) => bayFootprint(pt(x - receivingOrigin.x, y - receivingOrigin.y));
    expect(at(wall - .01)).toBe(true);
    expect(at(wall + .01)).toBe(false);
  }
  expect(receivingDoor.room.x + receivingOrigin.x).toBe(portal.x);
  expect(receivingDoor.hall.x).toBe(portal.x);
});

it('routes around the raised belt and pallets and distinguishes cover from low furniture', () => {
  const g = new Game(['blink']);
  g.startBayPractice();
  for (const p of [pt(2,-1), pt(2,0), pt(6,3), pt(6,4), pt(-2,3)]) {
    expect(g.go(p)).toBe(false);
  }
  g.pos = pt(6,2);
  expect(g.go(pt(6,5))).toBe(true);
  expect(g.route).toContainEqual(pt(5,3));
  expect(g.canBlink(pt(6,5))).toBe(false);
  expect(g.baySight(pt(6,2), pt(6,5))).toBe(true);
  expect(g.baySight(pt(2,1), pt(2,-2))).toBe(false);
});
