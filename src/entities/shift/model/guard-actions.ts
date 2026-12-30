import type { Guard, GuardHandle } from './guard';
import { type Point, advance, angle, checkTime, dist, gripTime, pace, pt, round, same } from './world';

export const stepNoise = (quiet:boolean, metal = false) => quiet ? 0 : metal ? 3.3 : 1.75;
export const driveNoise = 4.65;
export const investigationTime = 3.8;

export function checkSound(guard:Guard, remaining:number, dt:number,
  next:(from:Point, to:Point)=>Point|undefined, waypoint?:Point) {
  if (guard.sound && same(guard.pos, guard.sound)) {
    guard.sweep(dt);
    remaining -= dt;
    if (remaining <= 0) guard.sound = undefined;
    waypoint = undefined;
  } else if (guard.sound) {
    waypoint ??= next(guard.pos, guard.sound);
    if (!waypoint) guard.sound = guard.pos;
    else if (guard.walkTo(waypoint, dt, 2.14)) waypoint = undefined;
  }
  return { remaining, waypoint };
}

export function detained(owner:GuardHandle, player:Point, exposed:boolean, dt:number, reach:()=>boolean) {
  return owner.holdContact(exposed && dist(owner.pos, player) < .69 && reach(), dt) >= gripTime;
}

// The room supplies the next legal tile and checks dynamic blockers.
export function movePursuit(owner:GuardHandle, goal:Point, visible:boolean, urgent:boolean, dt:number,
  next:(from:Point, goal:Point)=>Point|undefined, open:(from:Point, to:Point)=>boolean) {
  const chase = owner.pursuit;
  if (!chase) return false;
  const { pos: here } = owner;
  // Slow down to check the corner when the runner slips out of sight.
  if (!visible && !urgent && chase.lost < .38 * pace) return true;
  if (!chase.next) {
    const cell = round(here);
    if (!same(cell, here)) owner.planPursuitStep(cell);
    else if (urgent || chase.lost < 3 * pace) {
      owner.planPursuitStep(next(cell, goal));
    }
  }
  if (chase.next) {
    const q = chase.next;
    if (!open(here, q)) {
      // A door or a moved cart can invalidate the next tile mid-stride.
      owner.planPursuitStep(same(here, round(here))
        ? undefined
        : pt(q.x + Math.sign(here.x - q.x), q.y + Math.sign(here.y - q.y)));
      return true;
    }
    const p = advance(here, q, dt * (chase.home ? 1.55 : visible || urgent ? 4.65 : 1.95));
    owner.advancePursuit(p, same(p, q));
    return true;
  }
  return false;
}

// Only a witnessed sighting updates the remembered destination.
export function pursue(owner:GuardHandle, player:Point, contact:boolean, dt:number, hooks:{
  exit?:Point; door?:Point; track?(goal:Point):void; cross?():void;
  capture(visible:boolean):boolean;
  move(goal:Point, visible:boolean, urgent:boolean):boolean;
  finish():void;
}) {
  const {pursuit:chase, pos:here} = owner;
  if (!chase) return;
  const visible = contact || owner.visible;
  if (visible) {
    owner.trackSighting(round(player), hooks.exit);
  } else owner.countLostTime(dt);
  const intercept = !visible && chase.tunnelExit;
  const door = hooks.door;
  const goal = chase.through && door ? door : intercept || chase.last;
  const urgent = intercept || chase.through || chase.backup;
  if (visible) owner.identify();
  else owner.resetSuspicion();
  hooks.track?.(goal);

  const facing = visible ? player : door && chase.coverDoor && same(here, goal) ? door : goal;
  if (!same(here, facing)) owner.face(angle(here, facing));
  if (chase.reaction > 0) {
    owner.reactToSighting(dt);
    return;
  }
  if (hooks.capture(visible)) return;
  if (chase.through && door && same(here, door)) {
    hooks.cross?.();
    return;
  }
  if (hooks.move(goal, visible, !!urgent)) return;
  if (!visible) {
    owner.searchFor(dt);
    if (chase.checking >= (intercept || chase.coverDoor ? 3.6 * pace : checkTime)) {
      hooks.finish();
    }
  }
}
