import { expect, it } from 'vitest';
import { forecastPatrol, Game, fixed, pace } from '../../../src/entities/shift';
import { PatrolPreview } from '../../../src/pages/shift/preview';

it('reuses the optic line between samples and refreshes on a distraction, pause edit or restart', () => {
  const view = new PatrolPreview();
  const g = new Game(['optic']);
  g.started = true;
  const start = view.read(g);
  g.tick(0.01);
  expect(view.read(g)).toBe(start);
  g.events.noise(fixed.radio, 10);
  const heard = view.read(g);
  expect(heard).not.toBe(start);
  expect(view.read(g)).toBe(heard);
  g.vault.open = true;
  const opened = view.read(g);
  expect(opened).not.toBe(heard);
  g.advanceFrame(0.11 * pace);
  const later = view.read(g);
  expect(later).not.toBe(opened);
  expect(view.read(new Game())).not.toBe(later);
});

it('does not record a simulated hatch report in the real mission', () => {
  const g = new Game(['optic']);
  g.started = true;
  g.ventilation.inside = true;
  g.patrolGuard.pos = { x: 2, y: 6 };
  g.patrol.assign('search', fixed.service, 3.8);
  const snapshot = JSON.stringify(g);
  forecastPatrol(g);
  expect([...g.events.used]).toEqual([]);
  expect(JSON.stringify(g)).toBe(snapshot);
});
