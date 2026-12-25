import { expect, it, vi } from 'vitest';
import { Game, pt } from '../../src/entities/shift';
import { createHubRen } from '../../src/pages/home/hub-ren';
import { HubWalk } from '../../src/pages/home/hub-walk';
import { rooms, spawn } from '../../src/pages/home/route';
import { createShiftRen } from '../../src/pages/shift/runtime/ren';
import type { SelfMenu } from '../../src/shared/ren/controls';

function hub() {
  const walk = new HubWalk(rooms[0], spawn);
  let quiet = false;
  const ren = createHubRen({
    walk: () => walk, quiet: () => quiet, toggle: () => { quiet = !quiet; },
    blocked: () => false, leave: vi.fn(), status: vi.fn(),
  });
  return { ren, target: rooms[0].exits[0], moving: () => walk.moving, replacement: spawn };
}

function mission() {
  const game = new Game();
  game.start();
  const ren = createShiftRen({ game, paused: false, aim: '' });
  return { ren, target: pt(2, 5), moving: () => !!game.player.route.length, replacement: pt(6, 6) };
}

for (const setup of [hub, mission]) {
  it(setup.name + ' stops once, keeps the path across stance changes and resumes explicitly', () => {
    const { ren, target, moving } = setup();
    const open = vi.fn<(options: SelfMenu) => void>();
    const tap = () => ren.self(ren.pressSelf()!, open);
    ren.move(target);
    expect(moving()).toBe(true);
    tap();
    expect(moving()).toBe(false);
    expect(open).not.toHaveBeenCalled();
    tap();
    const menu = open.mock.calls[0][0];
    expect(menu.cancel).toBeDefined();
    menu.toggle();
    expect(moving()).toBe(false);
    tap();
    const next = open.mock.calls[1][0];
    expect(next.quiet).toBe(!menu.quiet);
    next.resume!();
    expect(moving()).toBe(true);
    menu.cancel!();
    expect(moving()).toBe(true);
  });

  it(setup.name + ' forgets cancelled and replaced walks and never turns a late stop into a menu', () => {
    const { ren, target, replacement, moving } = setup();
    const open = vi.fn();
    ren.move(target);
    const command = ren.pressSelf()!;
    ren.stop();
    ren.self(command, open);
    expect(open).not.toHaveBeenCalled();
    ren.self('menu', menu => menu.cancel!());
    ren.resume();
    expect(moving()).toBe(false);
    ren.self('menu', open);
    expect(open.mock.calls[0][0].resume).toBeUndefined();
    ren.move(target);
    ren.stop();
    ren.move(replacement);
    ren.cancel();
    ren.resume();
    expect(moving()).toBe(false);
  });
}

it('rechecks room restrictions when a press or a menu outlives the playable state', () => {
  const game = new Game();
  game.start();
  const state = { game, paused: false, aim: '' as const };
  const ren = createShiftRen(state);
  ren.move(pt(2, 5));
  const command = ren.pressSelf()!;
  state.paused = true;
  expect(ren.pressSelf()).toBeUndefined();
  ren.self(command, vi.fn());
  expect(game.player.route.length).toBeGreaterThan(0);
  state.paused = false;
  ren.stop();
  ren.self('menu', menu => {
    state.paused = true;
    menu.resume!();
    expect(game.player.route).toHaveLength(0);
    expect(game.player.canResume).toBe(true);
  });
});
