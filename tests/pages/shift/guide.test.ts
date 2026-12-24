import {
  Game, names, pace, pt, seconds, type Point, Guide,
} from '../../../src/entities/shift';
import { expect, it } from 'vitest';

function stopAt(g: Game, guide: Guide, p: Point) {
  g.started = true;
  g.player.route = [p];
  expect(guide.update(g, true)).toBeUndefined();
  g.player.route = [];
  g.player.pos = p;
  g.player.trail.push(p);
  g.time += 0.7;
  expect(guide.update(g, true)).toBeUndefined();
  g.time += 0.6;
}

it('keeps the briefing clear and offers only movement while waiting at the lift', () => {
  const g = new Game(),
    guide = new Guide();
  expect(guide.update(g, true)).toBeUndefined();
  g.started = true;
  for (const t of [2, 8, 90]) {
    g.time = t;
    expect(guide.update(g, true)).toBe('step');
  }
  expect(guide.update(g, false)).toBeUndefined();
});
it('offers one local action after settling, then leaves the rest to discovery', () => {
  const g = new Game(),
    guide = new Guide();
  stopAt(g, guide, pt(1, 5));
  expect(guide.update(g, true)).toBe('locker');
  g.time += 4;
  expect(guide.update(g, true)).toBeUndefined();
  stopAt(g, guide, pt(1, 4));
  expect(guide.update(g, true)).toBeUndefined();
  stopAt(g, guide, pt(2, 4));
  expect(guide.update(g, true)).toBe('door');
  stopAt(g, guide, pt(7, 2));
  expect(guide.update(g, true)).toBe('light');
});
it('skips actions already tried in this run or previous runs', () => {
  const g = new Game(),
    guide = new Guide(new Set([names.locker]));
  stopAt(g, guide, pt(1, 4));
  expect(guide.update(g, true)).toBeUndefined();
  g.events.used.add(names.light);
  stopAt(g, guide, pt(7, 2));
  expect(guide.update(g, true)).toBeUndefined();
});
it('reveals the door on a blocked case tap and suppresses guidance in danger', () => {
  const g = new Game(),
    guide = new Guide();
  g.started = true;
  g.player.focus = 'case';
  expect(guide.update(g, true)).toBe('door');
  g.patrolGuard.visible = true;
  expect(guide.update(g, true)).toBeUndefined();
  g.patrolGuard.visible = false;
  g.vault.open = true;
  expect(guide.update(g, true)).toBeUndefined();
});
it('shows elapsed wall seconds at the slower mission tempo', () => {
  const g = new Game();
  g.started = true;
  for (let f = 0; f < 240; f++) g.advanceFrame(pace / 60);
  expect(g.time).toBeCloseTo(3);
  expect(seconds(g.time)).toBeCloseTo(4);
});

it('introduces the platform at the first floor stop without revealing the barrel or hatch', () => {
  const g = new Game(),
    guide = new Guide();
  stopAt(g, guide, pt(3, 7));
  expect(g.targets.available).not.toContain('barrel');
  expect(g.targets.available).not.toContain('service');
  expect(guide.update(g, true)).toBe('cart');
});
