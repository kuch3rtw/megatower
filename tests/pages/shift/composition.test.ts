import { expect, it, vi } from 'vitest';
import { Game, forecastPatrol, pt, relay } from '../../../src/entities/shift';
import { createGeometryLayer } from '../../../src/pages/shift/render/geometry';
import { createSurfaceLayer } from '../../../src/pages/shift/render/surface';

it('keeps commands, guards and event history local to each mission', () => {
  const first = new Game();
  const second = new Game();
  const initial = JSON.stringify(second);
  first.startVentPractice();
  first.player.go(relay.wires);
  first.events.record('practice');
  first.advanceFrame(0.5);
  expect(first.ventilation.inside).toBe(true);
  expect(first.time).toBeGreaterThan(0);
  expect(JSON.stringify(second)).toBe(initial);
  expect(second.events.used.size).toBe(0);
});

it('can replay a pending radio distraction without consuming it in the live mission', () => {
  const game = new Game(['optic']);
  game.started = true;
  game.props.radioAt = 0.2;
  game.player.go(pt(6, 6));
  const before = JSON.stringify(game);
  const path = forecastPatrol(game);
  expect(path).toHaveLength(20);
  expect(forecastPatrol(game)).toEqual(path);
  expect(JSON.stringify(game)).toBe(before);
  expect(game.events.used.size).toBe(0);
});

it('keeps zoom, background buffers and hit targets local to a canvas', () => {
  vi.stubGlobal('document', { createElement: () => ({}) });
  try {
    const surface = () => createSurfaceLayer({ getContext: () => ({}) } as unknown as HTMLCanvasElement);
    const a = surface();
    const b = surface();
    const targets = createGeometryLayer(a);
    const other = createGeometryLayer(b);
    a.camera.fit(390, 760, { x: 0, y: 138, width: 390, height: 462 });
    a.camera.scale(1.55);
    targets.tags.set('lift', { x: 10, y: 20, half: 4 });
    expect(a.floor(a.screen(pt(3, 3)))).toEqual(pt(3, 3));
    expect(b.camera.zoom).toBe(1);
    expect(b.backdrop).not.toBe(a.backdrop);
    expect(other.tags.size).toBe(0);
  } finally {
    vi.unstubAllGlobals();
  }
});
