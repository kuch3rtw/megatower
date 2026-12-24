import { expect, it, vi } from 'vitest';
import { Game, pt } from '../../../src/entities/shift';
import { Locker } from '../../../src/entities/shift/model/systems/locker';
import { PlayerMovement } from '../../../src/entities/shift/model/systems/player-movement';
import { RoomTransfer } from '../../../src/entities/shift/model/systems/room-transfer';
import { GuardResponse } from '../../../src/entities/shift/model/systems/guard-response';

it('keeps the active plan if a replacement path fails, then cancels competing orders on success', () => {
  const orders = { cancelRoom: vi.fn(), cancelTasks: vi.fn(), clearEntryHint: vi.fn() };
  const walkRoute = vi.fn<() => ReturnType<Game['routes']['walkRoute']>>();
  const player = new PlayerMovement({
    locked: false, cargo: { carried: false }, events: { note: vi.fn(), clearMessage: vi.fn() },
    ventilation: { inside: false, changingFloor: false }, devices: { cutting: false },
    passages: { beforeVault: false, cancelVaultJump: vi.fn(), waitingInside: false, exitFor: vi.fn(), exitTowards: vi.fn() },
    routes: { prefix: () => [], clear: () => true, walkRoute, blockedByVault: () => false },
    security: { explainEntry: vi.fn() }, locker: { leaveLocker: vi.fn() }, orders,
  });
  const old = pt(5, 7), target = pt(6, 6);
  player.route = [old];
  expect(player.go(target)).toBe(false);
  expect(player.route).toEqual([old]);
  expect(orders.cancelRoom).not.toHaveBeenCalled();
  walkRoute.mockReturnValue([target]);
  expect(player.go(target)).toBe(true);
  expect(player.route).toEqual([target]);
  expect(orders.cancelRoom).toHaveBeenCalledOnce();
  expect(orders.cancelTasks).toHaveBeenCalledOnce();
});

it('rechecks the landing on arrival before telling pursuers about a crossing', () => {
  const g = new Game([], false, { staffed: false });
  g.started = true;
  g.player.pos = g.door10.landing;
  const chase = { onRoomChange: vi.fn() };
  const transfer = new RoomTransfer({ ...g, locked: false, chase });
  transfer.approach();
  expect(g.door10.crossingRequested).toBe(true);
  g.player.pos = pt(6, 7);
  transfer.crossReceiving();
  expect(g.door10.crossingRequested).toBe(false);
  expect(g.door10.inside).toBe(false);
  expect(chase.onRoomChange).not.toHaveBeenCalled();
});

it('routes a confirmed sighting to pursuit or ranged aim without performing another sight check', () => {
  const g = new Game([], false, { staffed: false });
  const chase = { follow: vi.fn() };
  const aim = { acquire: vi.fn(), advance: vi.fn(), cancelShot: vi.fn() };
  const sighting = { visible: true, identified: true, distance: 2, contact: false };
  new GuardResponse({ ...g, chase, aim, capture: true }).react(sighting, 0.05);
  expect(chase.follow).toHaveBeenCalledWith(g.patrolGuard, 0.05, false);
  expect(aim.acquire).not.toHaveBeenCalled();
  new GuardResponse({ ...g, chase, aim, capture: false }).react(sighting, 0.05);
  expect(aim.acquire).toHaveBeenCalledWith(2);
  expect(chase.follow).toHaveBeenCalledOnce();
});

it('interrupts a pending radio transmission without silencing a call in the same room', () => {
  const g = new Game();
  g.watch!.inside = true;
  g.radio.notifyPartner(false, false, g.player.pos);
  expect(g.radio.call?.radio).toBe(true);
  g.radio.interrupt();
  expect(g.radio.call).toBeUndefined();
  g.watch!.inside = false;
  g.radio.notifyPartner(false, false, g.player.pos);
  g.radio.interrupt();
  expect(g.radio.call?.radio).toBe(false);
  g.radio.deliverCall();
  expect(g.watch!.pursuit?.backup).toBe(true);
});

it('does not release primed steam twice when a ladder crossing completes', () => {
  const g = new Game();
  const purge = vi.spyOn(g.bay, 'purge');
  g.devices.operate('valve');
  expect(g.devices.steamPrimed).toBe(true);
  g.devices.releaseSteam();
  g.devices.releaseSteam();
  expect(purge).toHaveBeenCalledOnce();
  expect(g.devices.steamPrimed).toBe(false);
});

it('checks the live guard view before hiding without constructing a session', () => {
  const watch = { visible: true };
  const patrolGuard = { resetSuspicion: vi.fn() };
  const player = {
    hidden: false, pos: pt(2, 1), exitLocker: vi.fn(),
    toggleHiding() { this.hidden = !this.hidden; },
  };
  const respond = vi.fn();
  const locker = new Locker({
    player, watch, patrolGuard, capture: true, time: 0,
    patrol: { mode: 'patrol' }, equipment: { cloakLeft: 0 }, vision: { sees: () => false },
    events: { clearMessage: vi.fn(), showEffect: vi.fn(), play: vi.fn(), respond },
  });

  expect(locker.toggleLocker()).toBe(false);
  expect(respond).toHaveBeenCalledOnce();
  expect(player.hidden).toBe(false);
  expect(patrolGuard.resetSuspicion).not.toHaveBeenCalled();

  watch.visible = false;
  expect(locker.toggleLocker()).toBe(true);
  expect(player.hidden).toBe(true);
  expect(patrolGuard.resetSuspicion).toHaveBeenCalledOnce();
});

it('cancels just the recovered item without dropping another queued action', () => {
  const { player } = new Game();
  const order = { id: 'radio' as const, label: 'Радио', dir: 0, state: false };
  player.queueOrder(order);
  player.select('case');
  player.cancelItem('case');
  expect(player.focus).toBeUndefined();
  expect(player.takeOrder()).toBe(order);
  expect(player.takeOrder()).toBeUndefined();
});

it('keeps the original chase separate from an actor copy during a door crossing', () => {
  const { patrolGuard } = new Game();
  const chase = patrolGuard.startPursuit(pt(1, 2), 0);
  patrolGuard.beginCrossing(1);
  const copy = patrolGuard.copy();
  expect(copy.advanceCrossing(1, 1, false)).toBe(true);
  expect(copy.pursuit?.crossing).toBe(0);
  expect(chase.crossing).toBe(1);
  expect(patrolGuard.inside).toBe(false);
  expect(copy.inside).toBe(true);
});
