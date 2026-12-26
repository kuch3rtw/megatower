import { expect, it } from 'vitest';
import { Game, pt } from '../../../src/entities/shift';
import { renCommand } from '../../../src/shared/ren/tap';

function start() {
  const g = new Game();
  g.start();
  return g;
}

it.each([false,true])('stops between cells and waits for explicit resume, quiet=%s', quiet => {
  const g = start();
  const p = g.player;
  p.quiet = quiet;
  expect(renCommand(!!p.route.length)).toBe('menu');
  expect(p.walk(pt(2,5))).toBe(true);
  g.advanceFrame(.12);
  const position = p.pos, steps = [...p.route], guard = g.patrolGuard.pos;
  expect(Number.isInteger(position.y)).toBe(false);
  expect(renCommand(!!p.route.length)).toBe('stop');
  p.interrupt();
  expect(p.route).toEqual([]);
  expect(renCommand(!!p.route.length)).toBe('menu');
  g.advanceFrame(5);
  expect(g.time).toBeGreaterThan(2);
  expect(g.patrolGuard.pos).not.toEqual(guard);
  expect(p.pos).toEqual(position);
  expect(p.quiet).toBe(quiet);
  expect(p.resume()).toBe(true);
  expect(p.route).toEqual(steps);
  expect(p.resume()).toBe(false);
  g.advanceFrame(.1);
  expect(p.pos).not.toEqual(position);
});

it('refuses to resume through a newly blocked tile and accepts a replacement', () => {
  const g = start(), p = g.player;
  p.walk(pt(2,5));
  g.advanceFrame(.14);
  p.interrupt();
  g.props.cart = pt(2,5);
  expect(p.resume()).toBe(false);
  expect(p.route).toEqual([]);
  expect(p.walk(pt(6,6))).toBe(true);
  expect(p.canResume).toBe(false);
  g.advanceFrame(.8);
  expect(p.pos).toEqual(pt(6,6));
  expect(p.resume()).toBe(false);
});

it('does not resume queued actions or replay an old destination', () => {
  const g = start(), p = g.player;
  p.walk(pt(2,5));
  p.interrupt();
  p.go(pt(6,6));
  p.interrupt();
  expect(p.canResume).toBe(false);
  expect(p.route).toEqual([]);
});

it('keeps the pursuit running while Ren is stopped', () => {
  const g = start();
  g.player.pos = pt(4,3);
  g.tick(.01);
  expect(g.chase.local).toBeDefined();
  expect(g.player.walk(pt(6,7))).toBe(true);
  g.tick(.04);
  g.player.interrupt();
  const pos = g.player.pos;
  g.advanceFrame(.1);
  expect(g.player.pos).toEqual(pos);
  expect(g.player.canResume).toBe(true);
  expect(g.chase.local).toBeDefined();
});
