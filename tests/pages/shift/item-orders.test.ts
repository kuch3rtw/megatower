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

function atReader() {
  const game = new Game([], false, { staffed: false });
  game.started = true;
  game.player.pos = pt(2, 3);
  game.vault.collectCard();
  return game;
}

it('scans once, waits for the shutter and picks up K17 without a second order', () => {
  const g = atReader();
  const scan = vi.spyOn(g.vault, 'operateVault');
  g.actions.interact('case');
  expect(scan).toHaveBeenCalledWith(true, false);
  expect(g.security.sensorsArmed).toBe(false);
  g.advanceFrame(.2);
  expect(g.player.pos).toEqual(pt(2, 3));
  expect(g.player.queued?.collectCase).toBe(true);
  for (let i=0; i<500 && !g.cargo.carried; i++) g.tick(1/60);
  expect(scan).toHaveBeenCalledTimes(1);
  expect(g.cargo.carried).toBe(true);
  expect(g.player.queued).toBeUndefined();
});

it('cancels the pickup if the player changes destination while 09 opens', () => {
  const g = atReader();
  g.actions.interact('case');
  g.player.walk(pt(2,4));
  g.advanceFrame(1);
  expect(g.player.queued).toBeUndefined();
  expect(g.cargo.carried).toBe(false);
  expect(g.player.pos).toEqual(pt(2,4));
});

it('keeps an already open door open and respects a lock acquired during the approach', () => {
  const g = atReader();
  g.actions.interact('case', true);
  g.vault.setVaultDoor(true);
  g.actions.arrive();
  expect(g.vault.open).toBe(true);
  const locked = atReader();
  locked.actions.interact('case', true);
  locked.vault.lockDoor();
  locked.actions.arrive();
  expect(locked.vault.open).toBe(false);
  expect(locked.player.queued).toBeUndefined();
});
