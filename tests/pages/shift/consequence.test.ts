import { expect, it } from 'vitest';
import { Game, barrelStop, fixed, pace, pt, type InteractionId } from '../../../src/entities/shift';
import { createOrientation } from '../../../src/pages/shift/orientation';
import { consequence } from '../../../src/pages/shift/runtime/consequence';

function preview(g: Game, id: InteractionId | '10') {
  return consequence(g, { room: g.door10.inside ? 'bay' : 'hall', id,
    cell: g.player.pos, position: g.player.pos, offset: pt(0, 0) }, false);
}

it('previews both slides without issuing a command or starting noise', () => {
  const g = new Game();
  g.start();
  expect(preview(g, 'cart')).toMatchObject({ noise: true, move: { from: pt(3, 5), to: pt(4, 5) } });
  expect(preview(g, 'barrel')).toMatchObject({ noise: true, move: { from: fixed.service, to: barrelStop } });
  expect(g.props.rattle).toBe(0);
  expect(g.props.cartMoved).toBe(false);
  expect(g.props.barrel).toBe(fixed.service);
  expect(g.player.route).toHaveLength(0);
  expect(g.player.queued).toBeUndefined();
});

it('withdraws the ghost when the destination becomes occupied or the rail ends', () => {
  const g = new Game();
  g.start();
  g.patrolGuard.pos = barrelStop;
  expect(preview(g, 'barrel')?.warning).toBe(true);
  expect(preview(g, 'barrel')?.move).toBeUndefined();
  g.patrolGuard.pos = pt(4, 5);
  expect(preview(g, 'cart')?.warning).toBe(true);
  expect(preview(g, 'cart')?.move).toBeUndefined();
  g.props.cart = pt(5, 5);
  expect(preview(g, 'cart')?.detail).toContain('Конец');
});

it('pairs the opening lines with the right readers and respects first visits per run', () => {
  const g = new Game();
  g.start();
  const intro = createOrientation();
  expect(g.watch?.speech(0)?.cue).toBe('09');
  expect(g.watch?.speech(2 * pace)?.cue).toBe('10');
  expect(g.watch?.speech(4 * pace)).toBeUndefined();
  expect(intro(g, true)).toBe('hall');
  g.ventilation.changeLevel(true);
  expect(intro(g, false)).toBeUndefined();
  expect(intro(g, true)).toBe('vent');
  g.ventilation.changeLevel(false);
  g.door10.enterRoom(true);
  expect(intro(g, true)).toBe('bay');
  g.door10.enterRoom(false);
  expect(intro(g, true)).toBeUndefined();
  const next = new Game();
  next.startBayPractice();
  expect(intro(next, true)).toBe('bay');
  next.time += 6 * pace;
  expect(intro(next, true)).toBeUndefined();
});

it('updates door and equipment warnings from live state', () => {
  const g = new Game();
  g.start();
  expect(preview(g, 'door')?.warning).toBe(true);
  g.vault.collectCard();
  g.vault.setVaultDoor(true);
  expect(preview(g, 'door')?.noise).toBe(true);
  const bay = new Game();
  bay.startBayPractice();
  expect(preview(bay, 'purge')?.detail).toContain('8 с');
  bay.bay.purge();
  expect(preview(bay, 'purge')?.warning).toBe(true);
});
