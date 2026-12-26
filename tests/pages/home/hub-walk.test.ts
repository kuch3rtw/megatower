import { expect, it } from 'vitest';
import { HubWalk } from '../../../src/pages/home/hub-walk';
import { actions } from '../../../src/pages/home/furnishings';
import { planWalk, rooms, spawn } from '../../../src/pages/home/route';

const room = rooms[0], exit = room.exits[0];

it('reuses the held route until the next edge and commits the displayed steps', () => {
  const walk = new HubWalk(room, spawn);
  walk.go(exit, exit);
  const target = actions.bunk.at;
  const preview = walk.previewPath(target)!;
  expect(preview[0]).toEqual(walk.path[0]);
  for (let frame = 0; frame < 10; frame++) {
    walk.advance(1 / 60, false);
    expect(walk.previewPath({ ...target })).toBe(preview);
  }
  walk.advance(1, false);
  const next = walk.previewPath(target);
  expect(next).not.toBe(preview);
  expect(next).toEqual(planWalk(room, walk.pos, walk.path[0], target));
  expect(walk.go(target, 'bunk')).toBe(true);
  expect(walk.path).toBe(next);
  expect(walk.exit).toBeUndefined();
});

it('stops between cells and resumes the same exit even after an invalid tap', () => {
  const walk = new HubWalk(room, spawn);
  walk.go(exit, exit);
  walk.advance(.1, true);
  expect(Math.hypot(walk.pos.x - spawn.x, walk.pos.y - spawn.y)).toBeCloseTo(.156);
  const steps = walk.path, stopped = { ...walk.pos };
  expect(walk.stop()).toBe(true);
  expect(walk.go({ x: -1, y: -1 })).toBe(false);
  walk.advance(1, false);
  expect(walk.pos).toEqual(stopped);
  expect(walk.resume()).toBe(true);
  expect(walk.path).toBe(steps);
  expect(walk.exit).toBe(exit);
  const count = steps.length;
  for (let i = 1; i < count; i++) expect(walk.advance(1, false)).toBeUndefined();
  expect(walk.advance(1, false)).toBe(exit);
  expect(walk.advance(1, false)).toBeUndefined();
});

it('validates a saved walk without silently taking a detour', () => {
  const area = { ...room, blocked: [...room.blocked!] };
  const walk = new HubWalk(area, spawn);
  walk.go(exit, exit);
  const first = walk.path[0];
  walk.advance(.1, false);
  walk.stop();
  area.blocked.push(first);
  expect(walk.resume()).toBe(false);
  expect(walk.paused).toBe(true);
  expect(walk.moving).toBe(false);
  area.blocked.pop();
  expect(walk.resume()).toBe(true);
});

it('keeps the interaction on pause and consumes it once even at zero distance', () => {
  const walk = new HubWalk(room, {x:2,y:2});
  walk.go(actions.board.at, 'board');
  walk.advance(.1, false);
  expect(walk.stop()).toBe(true);
  expect(walk.advance(1, false)).toBeUndefined();
  expect(walk.resume()).toBe(true);
  expect(walk.advance(1, false)).toBe('board');
  expect(walk.go(actions.board.at, 'board')).toBe(true);
  expect(walk.moving).toBe(false);
  expect(walk.advance(0, false)).toBe('board');
  expect(walk.advance(0, false)).toBeUndefined();
});

it('keeps the indicated side of a fixture and forgets it on cancellation', () => {
  const area = { ...room, items: [], blocked: [{ x: 2, y: 2 }] };
  const walk = new HubWalk(area, { x: 3, y: 2 });
  const cells = [{x:3,y:3}, {x:2,y:3}, {x:1,y:3}, {x:1,y:2}, {x:1,y:1}];
  const target = cells[4];
  const direct = walk.steer(target);
  const otherSide = walk.steer(cells[3], direct);
  const trail = walk.steer(target, otherSide);
  expect(walk.previewPath(target)).toEqual(cells);
  walk.clearPreview();
  expect(walk.previewPath(target)!.length).toBeLessThan(cells.length);
  expect(walk.go(target, 'floor', trail)).toBe(true);
  expect(walk.path).toEqual(cells);
});
