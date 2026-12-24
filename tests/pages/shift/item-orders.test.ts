import { expect, it, vi } from 'vitest';
import { Game, fixed, items, pt } from '../../../src/entities/shift';
import { itemOrders } from '../../../src/entities/shift/model/systems/item-actions';
import { createCommands } from '../../../src/entities/shift/model/systems/item-commands';

it('queues an injected command and rejects a stale order before execution', () => {
  const g = new Game();
  const use = vi.fn(() => true);
  const approach = vi.fn(() => false);
  let on = false;
  const commands = {
    ...createCommands(g),
    radio: {
      label: () => 'Проверить связь',
      switched: () => on,
      execute: () => false as const,
    },
  };
  const actions = itemOrders(g, commands, { canUseFrom: () => true, approach, plan: vi.fn() }, { use }, {
    cancelOtherOrders: vi.fn(), clearEntryHint: vi.fn(),
  });
  actions.interact('radio', true);
  expect(g.player.queued?.label).toBe('Проверить связь');
  expect(approach).not.toHaveBeenCalled();
  on = true;
  actions.arrive();
  expect(g.player.queued).toBeUndefined();
  expect(use).not.toHaveBeenCalled();
  actions.interact('radio', true);
  actions.arrive();
  actions.arrive();
  expect(use).toHaveBeenCalledTimes(1);
  expect(use).toHaveBeenCalledWith('radio', commands.radio, false, 0);
});

it('reads positions and reach without binding or executing any commands', () => {
  const g = new Game();
  const actions = vi.spyOn(g, 'actions', 'get');
  for (const id of items) {
    expect(g.targets.at(id)).toBeDefined();
    g.targets.near(id);
  }
  g.startBayPractice();
  expect(g.zone.receiving).toBe(true);
  expect(g.targets.canInteract('radio')).toBe(false);
  expect(g.targets.canInteract('rail')).toBe(true);
  expect(actions).not.toHaveBeenCalled();
});

it('binds commands once per session and reads current state when invoked', () => {
  const a = new Game();
  const b = new Game();
  const actions = a.actions;
  a.player.pos = pt(fixed.radio.x + 1, fixed.radio.y);
  expect(actions.use('radio')).toBe(true);
  expect(actions.label('radio')).toBe('Отменить таймер');
  expect(b.actions.label('radio')).toBe('Завести на 4 с');
  expect(a.actions).toBe(actions);
});
