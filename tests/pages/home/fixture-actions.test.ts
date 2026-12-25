import { expect, it, vi } from 'vitest';
import { createFixtureActions } from '../../../src/pages/home/fixture-actions';
import { actions } from '../../../src/pages/home/furnishings';
import { spawn } from '../../../src/pages/home/route';

function setup() {
  const ui = { go: vi.fn(), inspect: vi.fn(), status: vi.fn(), mail: vi.fn() };
  return { ...ui, fixtures: createFixtureActions(ui) };
}

it('distinguishes walking to the computer, sitting down and opening mail', () => {
  const { fixtures, go, inspect, mail } = setup();
  const desk = actions.desk.at;
  const menu = fixtures.menu('desk', spawn, false);
  menu.resume!();
  menu.toggle();
  expect(go.mock.calls).toEqual([[desk], [desk, 'desk']]);
  expect(fixtures.menu('desk', desk, false).resume).toBeUndefined();
  fixtures.start('desk');
  fixtures.advance(1);
  expect(mail).not.toHaveBeenCalled();
  fixtures.advance(1);
  fixtures.advance(1);
  expect(mail.mock.calls).toEqual([[true]]);
  const seated = fixtures.menu('desk', desk, false);
  expect(seated.subject.action).toBe('Встать');
  seated.resume!();
  expect(inspect).toHaveBeenCalledWith('desk');
  seated.toggle();
  expect(go).toHaveBeenLastCalledWith(desk);
  fixtures.leave();
  expect(mail).toHaveBeenLastCalledWith(false);
  expect(fixtures.advance(1)).toBe(true);
  expect(fixtures.advance(1)).toBe(true);
  expect(fixtures.state.slide).toBe(0);
  expect(fixtures.advance(0)).toBe(false);
});

it('shows the board only once and automatically ends the interaction', () => {
  const { fixtures, inspect } = setup();
  fixtures.start('board');
  fixtures.advance(1);
  fixtures.advance(1);
  expect(inspect.mock.calls).toEqual([['board']]);
  expect(fixtures.state.current).toBeUndefined();
});

it('interrupts opening the safe without firing the completed interaction', () => {
  const { fixtures, status } = setup();
  fixtures.start('safe');
  fixtures.advance(.7);
  expect(fixtures.state.door).toBeGreaterThan(0);
  expect(fixtures.menu('safe', actions.safe.at, false).subject.action).toBe('Закрыть сейф');
  fixtures.leave();
  fixtures.advance(1);
  expect(fixtures.state.door).toBe(0);
  expect(status).not.toHaveBeenCalledWith('Сейф открыт');
});

it('finishes waking before a queued walk and preserves normal bunk interactions', () => {
  const { fixtures, status } = setup();
  fixtures.wake();
  const { state } = fixtures;
  expect(state.pose).toMatchObject({ recline:1, legs:1, turn:1, sit:1 });
  expect(spawn.x+.5+state.pose.dx).toBeCloseTo(actions.bunk.rest[0]);
  expect(spawn.y+.5+state.pose.dy).toBeCloseTo(actions.bunk.rest[1]);
  fixtures.leave();
  fixtures.advance(.8);
  expect(state.pose.recline).toBeLessThan(1);
  expect(state.pose.legs).toBe(1);
  fixtures.advance(.8);
  expect(state.pose).toMatchObject({ recline:0, legs:0, turn:0, sit:1 });
  fixtures.advance(1);
  expect(fixtures.advance(.01)).toBe(false);
  expect(status).not.toHaveBeenCalled();
  fixtures.start('bunk');
  fixtures.advance(3);
  expect(state.pose).toMatchObject({ recline:0, sit:1 });
});
