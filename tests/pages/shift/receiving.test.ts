import { expect, it } from 'vitest';
import { doorOpacity, openPassage } from '../../../src/pages/shift/occlusion';
import { project } from '../../../src/pages/shift/projection';
import { Game, pt, portal, bayFootprint, receivingDoor, receivingFloor, receivingOrigin } from '../../../src/entities/shift';

function start(receiving = true) {
  const g = new Game([], false, { receiving, staffed: false });
  g.started = true;
  g.player.quiet = true;
  return g;
}

function enter() {
  const g = start();
  g.advanceFrame(3);
  g.transfer.approach();
  g.advanceFrame(4.6);
  g.advanceFrame(g.door10.duration * (1 - g.door10.progress));
  expect(g.door10.inside).toBe(true);
  expect(g.player.pos).toEqual(pt(2, 6));
  expect(g.vision.seen).toBe(0);
  return g;
}

it('crosses the recessed doorway without rotating the floor plan', () => {
  const g = enter();
  const inside = pt(g.player.pos.x + receivingOrigin.x, g.player.pos.y + receivingOrigin.y);
  expect(inside).toEqual(pt(receivingDoor.hall.x, receivingDoor.hall.y - 2));
  expect(g.player.facing).toBe(Math.PI);
  expect(g.player.route).toEqual([]);
  while (!g.outcome && g.door10.thresholdWatched && g.time < 25) g.advanceFrame(.1);
  g.transfer.approach();
  g.advanceFrame(0.1);
  expect(g.player.pos).toEqual(pt(inside.x, inside.y + 2));
  expect(g.player.facing).toBe(0);
});

it('keeps the original warehouse isolated and requires an explicit door order', () => {
  const original = start(false);
  original.transfer.approach();
  expect(original.player.route).toEqual([]);
  const g = start();
  g.advanceFrame(3);
  g.transfer.approach();
  g.advanceFrame(0.25);
  g.player.stop();
  expect(g.door10.crossingRequested).toBe(false);
  g.player.go(receivingDoor.hall);
  g.advanceFrame(4);
  expect(g.player.pos).toEqual(receivingDoor.hall);
  expect(g.door10.inside).toBe(false);
});

it('keeps the patrol on the same clock through four round trips', () => {
  const g = start(), control = start(false);
  function wait(seconds: number) {
    for (const game of [g, control]) game.advanceFrame(seconds);
    expect([g.patrolGuard.pos, g.patrolGuard.heading, g.patrolGuard.step, g.patrolGuard.wait, g.patrol.mode]).toEqual([
      control.patrolGuard.pos, control.patrolGuard.heading, control.patrolGuard.step, control.patrolGuard.wait, control.patrol.mode,
    ]);
  }
  wait(3);
  g.transfer.approach();
  wait(4.6);
  wait(g.door10.duration * (1 - g.door10.progress));
  for (let i = 0; i < 4; i++) {
    expect(g.door10.inside).toBe(true);
    if (i === 3) wait(26);
    for (let j = 0; j < 80 && g.door10.thresholdWatched; j++) wait(0.2);
    g.transfer.approach();
    wait(0.05);
    if (g.door10.inside && g.door10.thresholdWatched) {
      while (!g.outcome && g.door10.thresholdWatched && g.time < 80) wait(0.1);
      g.transfer.approach();
      wait(0.05);
    }
    expect(g.door10.inside).toBe(false);
    expect(g.player.pos).toEqual(receivingDoor.hall);
    g.transfer.approach();
    expect(g.door10.crossingRequested).toBe(false);
    wait(g.door10.duration);
    if (i !== 3) {
      g.transfer.approach();
      wait(g.door10.duration + 0.05);
    }
  }
  expect(g.outcome).toBe('');
  expect(g.door10.returnedFromReceiving).toBe(true);
});

it('keeps footsteps and interactions inside the receiving room', () => {
  const g = enter();
  g.player.quiet = false;
  expect(g.player.go(pt(3, 3))).toBe(false);
  expect(g.player.go(pt(6, 6))).toBe(true);
  expect(g.player.route.every(receivingFloor)).toBe(true);
  g.actions.interact('light');
  g.advanceFrame(4);
  expect(g.player.pos).toEqual(pt(6, 6));
  expect(g.props.power).toBe(true);
  expect(g.patrol.mode).toBe('patrol');
  expect(g.vision.seen).toBe(0);
  expect(g.cargo.parcel.kind).toBe('home');
});

it('rechecks the exit at arrival and waits for another tap after danger passes', () => {
  const g = enter();
  g.player.go(pt(2, 5));
  g.advanceFrame(0.6);
  g.patrolGuard.pos = pt(5, 1);
  g.patrolGuard.wait = 2;
  g.transfer.approach();
  g.advanceFrame(0.7);
  expect(g.door10.inside).toBe(true);
  expect(g.door10.crossingRequested).toBe(false);
  g.advanceFrame(10);
  expect(g.door10.inside).toBe(true);
});

it('keeps warehouse changes and an ongoing investigation across the door', () => {
  const g = start();
  g.player.pos = receivingDoor.hall;
  g.props.power = false;
  g.vault.open = true;
  g.props.cart = pt(4, 5);
  g.patrol.assign('investigate', pt(1, 6), 2);
  g.transfer.approach();
  g.advanceFrame(0.4);
  expect(g.door10.inside).toBe(true);
  expect(g.patrol.mode).toBe('investigate');
  g.advanceFrame(1.7);
  expect(g.door10.thresholdWatched).toBe(true);
  g.transfer.approach();
  g.advanceFrame(0.5);
  expect(g.door10.inside).toBe(true);
  expect(g.door10.thresholdWatched).toBe(false);
  g.transfer.approach();
  g.advanceFrame(0.6);
  expect(g.door10.inside).toBe(false);
  expect([g.props.power, g.vault.open, g.props.cart]).toEqual([false, true, pt(4, 5)]);
});

it('resolves a capture at the threshold before allowing a transition', () => {
  const g = start();
  g.patrolGuard.pos = g.player.pos = receivingDoor.hall;
  g.transfer.approach();
  g.advanceFrame(0.1);
  expect(g.outcome).toBe('lost');
  expect(g.door10.inside).toBe(false);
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
  g.player.pos = receivingDoor.hall;
  for (const direction of [-1, 1]) {
    g.transfer.approach();
    g.tick(1 / 60);
    const worldY = () => g.door10.doorwayPosition.y + (g.door10.inside ? receivingOrigin.y : 0);
    expect(worldY()).toBe(direction < 0 ? 1 : -1);
    expect(g.door10.duration).toBeGreaterThanOrEqual(2 / 2.1);
    g.advanceFrame(g.door10.duration / 4);
    expect(g.door10.blend).toBeLessThan(g.door10.progress);
    expect(worldY()).toBeCloseTo(-direction / 2);
    g.advanceFrame(g.door10.duration / 4);
    expect(worldY()).toBeCloseTo(0);
    expect(g.door10.blend).toBeCloseTo(.5);
    g.advanceFrame(g.door10.duration / 4);
    expect(g.door10.blend).toBeGreaterThan(g.door10.progress);
    g.advanceFrame(g.door10.duration / 4);
    expect(worldY()).toBe(direction < 0 ? -1 : 1);
  }
});

it('connects both wings to door 10 and keeps walking routes on the deck', () => {
  const g = new Game();
  g.started = g.door10.inside = true;
  g.player.pos = receivingDoor.room;
  let cells = 0;
  for (let x = -2; x <= 6; x++) for (let y = -2; y <= 6; y++) {
    const p = pt(x, y);
    if (!receivingFloor(p)) continue;
    cells++;
    expect(g.player.go(p)).toBe(true);
    expect(g.player.route.every(receivingFloor)).toBe(true);
    g.player.stop();
  }
  expect(cells).toBe(47);
  // Neither a path to the rear aisle nor a blink may pass through the cabinet.
  expect(g.player.go(pt(1,0))).toBe(false);
  g.player.pos = pt(1,1);
  expect(g.bay.baySight(g.player.pos,pt(1,-1))).toBe(false);
  expect(g.equipment.canBlink(pt(1,-1))).toBe(false);
  expect(g.player.go(pt(1,-1))).toBe(true);
  expect(g.player.route).not.toContainEqual(pt(1,0));
  g.player.stop();
  g.player.pos = receivingDoor.room;
  g.bay.collectSpare();
  expect(g.player.route).toContainEqual(pt(0, 4));
  expect(g.player.route).toContainEqual(pt(0, 3));
});

it('blocks sight and blink across the service stack, parcel cage and recessed corner', () => {
  const g = new Game(['blink']);
  g.started = g.door10.inside = g.watch!.inside = true;
  for (const [from,to] of [
    [pt(-2, 2), pt(0, 2)], [pt(4, -1), pt(1, -1)], [pt(0, 1), pt(1, -1)],
  ]) {
    g.player.pos = g.watch!.pos = from;
    expect(g.watch!.line(g, to)).toBe(false);
    expect(g.equipment.canBlink(to)).toBe(false);
    expect(g.player.go(to)).toBe(true);
    g.player.stop();
  }
  g.player.pos = pt(0, 4);
  expect(g.equipment.canBlink(pt(0, 1))).toBe(true);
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
  g.player.quiet = false;
  for (const p of [pt(2,-1), pt(2,0), pt(6,3), pt(6,4), pt(-2,3)]) {
    expect(g.player.go(p)).toBe(false);
  }
  g.player.pos = pt(6,2);
  expect(g.player.go(pt(6,5))).toBe(true);
  expect(g.player.route).toContainEqual(pt(5,3));
  expect(g.equipment.canBlink(pt(6,5))).toBe(false);
  expect(g.bay.baySight(pt(6,2), pt(6,5))).toBe(true);
  expect(g.bay.baySight(pt(2,1), pt(2,-2))).toBe(false);
});
