import { expect, it } from 'vitest';
import { Game, pt, relay } from '../../../src/entities/shift';
import { arcActions } from '../../../src/pages/shift/runtime/action-arc';
import { guardPlan } from '../../../src/pages/shift/runtime/guard';

const at = { cell: pt(6, 6), position: pt(6, 6), offset: pt(0, 0) };
function hall(g: Game, id: 'door' | '10' | 'case' | 'cart' | 'light') {
  return arcActions(g, { ...at, room: 'hall', id }, false);
}

it.each(['door', '10'] as const)('offers only a walk before unlocking %s', id => {
  const g = new Game();
  g.start();
  expect(hall(g, id)).toMatchObject({ walk: true, use: false });
  if (id === '10') g.door10.collectPass();
  else g.vault.collectCard();
  expect(hall(g, id)).toMatchObject({ walk: true, use: true });
  expect(g.door10.crossingRequested || g.vault.open).toBe(false);
  expect(g.player.route).toEqual([]);
});

it('shows only information for the case behind the shutter, then restores pickup', () => {
  const g = new Game();
  g.start();
  const closed = hall(g, 'case');
  expect(closed).toMatchObject({ walk: false, use: false });
  expect(closed.steps).toBeUndefined();
  g.vault.collectCard();
  g.vault.setVaultDoor(true);
  expect(hall(g, 'case').use).toBe(true);
});

it('separates a risky action from an impossible one', () => {
  const g = new Game();
  g.start();
  expect(hall(g, 'light')).toMatchObject({ use: true, effect: { warning: true } });
  g.props.cart = pt(5, 5);
  expect(hall(g, 'cart')).toMatchObject({ walk: true, use: false });
});

it('keeps walking available during a chase without offering theft or inspection', () => {
  const g = new Game();
  g.start();
  const choice = () => arcActions(g, { ...at, room: 'guard', id: 'patrol', inside: false,
    plan: guardPlan(g, 'patrol', at.cell, false) }, false);
  expect(choice().use).toBe(true);
  g.patrolGuard.pursuit = { last: g.player.pos, lost: 0, reaction: .2, grip: 0, checking: 0 };
  expect(choice()).toMatchObject({ walk: true, use: false });
  g.patrolGuard.pursuit = undefined;
  g.vault.collectCard();
  expect(choice().use).toBe(false);
});

it('replaces walking with a single push at the ladder and hides spent tools', () => {
  const g = new Game();
  g.start();
  g.ventilation.changeLevel(true);
  const vent = (id: 'exit' | 'tools') => arcActions(g, { ...at, room: 'vent', id, cell: relay[id] }, false);
  g.player.pos = relay.tools;
  expect(vent('exit')).toMatchObject({ walk: true, use: false });
  g.player.pos = relay.exit;
  expect(vent('exit')).toMatchObject({ walk: false, use: true });
  g.devices.toolsEmpty = true;
  expect(vent('tools')).toMatchObject({ walk: true, use: false });
});

it('keeps a risky door usable and only blocks it while the patrol occupies the opening', () => {
  const g = new Game();
  g.start();
  g.vault.collectCard();
  g.patrolGuard.pos = pt(2, 3);
  expect(hall(g, 'door')).toMatchObject({ use: true, effect: { warning: true, detail: expect.stringContaining('Патрульный') } });
  g.patrolGuard.pos = pt(2, 2.5);
  expect(hall(g, 'door')).toMatchObject({ use: false, effect: { blocked: true } });
  g.patrolGuard.pos = pt(5, 5);
  expect(hall(g, 'door').effect?.warning).toBeFalsy();
  expect(hall(g, 'door').use).toBe(true);
});
