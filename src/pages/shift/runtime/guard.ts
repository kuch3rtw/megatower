import { approachTime, nearbyFloor, nextMeeting, stopWindow } from './intercept';
import { dist, same, type Game, type Point } from '../../../entities/shift';

export type GuardId = 'patrol' | 'watch';
export const guardName = (id: GuardId) => id === 'watch' ? 'Дежурный' : 'Патрульный';
export const guardFor = (g: Game, id: GuardId) => id === 'watch' ? g.watch : g.patrolGuard;

export function guardPlan(g: Game, id: GuardId, floor: Point, paused: boolean) {
  const guard = guardFor(g, id)!;
  const ten = id === 'watch';
  const name = guardName(id);
  const pass = ten ? '№10 · Приёмка' : '№09 · Хранилище';
  const owned = ten ? g.door10.hasTen : g.vault.hasCard;
  const blocked = !ten && g.vault.doorLocked;
  const sheltered = g.player.hidden || g.passages.waitingInside;
  const eligible = !sheltered && !owned && !blocked && !guard.pursuit && !g.lift.ascending && !g.chase.local;
  const canTry = eligible && !guard.scanning;
  const window = stopWindow(g, guard);
  const near = g.theft.canTakeAt(id, g.player.pos);
  const rear: Point[] = [];
  let destination: Point | undefined;
  let best = Infinity;
  let directPath: readonly Point[] | undefined;
  const dangerous = (cell: Point) => g.guards.some(n => n.inside === guard.inside &&
    n.drawsSector(g) && (dist(cell, n.pos) < .8 || n.sees(g, cell)));
  for (const q of nearbyFloor(g, guard)) {
    const behind = canTry && g.theft.canTakeAt(id, q);
    if (behind) rear.push(q);
    const path = g.player.planWalk(q, paused);
    if (!path?.length || path.some(p => dist(p, guard.pos) < .57)) continue;
    const cost = (behind ? 0 : 1000) + path.length + path.filter(dangerous).length * 10 + dist(q, guard.pos) * .1;
    if (cost < best) {
      best = cost;
      destination = q;
      directPath = behind ? path : undefined;
    }
  }
  const inTime = directPath && approachTime(g, directPath) + .1 < window.left;
  const forecast = eligible ? nextMeeting(g, id, paused) : undefined;
  const preferMeeting = forecast && !forecast.danger.length && directPath?.some(dangerous);
  const steal = near ? g.player.pos : inTime && !preferMeeting ? destination : undefined;
  const approach = !!steal && !near;
  const meeting = !steal ? forecast?.plan : undefined;
  const direct = g.player.planWalk(floor, paused);
  const walk = approach ? steal : direct?.length && direct.every(p => dist(p, guard.pos) >= .57) ? floor : destination;
  const walkSteps = walk && g.player.planWalk(walk, paused);
  const steps = meeting ? g.player.planWalk(meeting.cell, paused) : walkSteps;
  const danger = meeting && forecast ? forecast.danger : steps?.filter(dangerous) ?? [];
  const chasing = !!guard.pursuit || !!g.chase.local;
  const offRoute = guard.sound || (!ten && g.patrol.mode !== 'patrol');
  const reason = chasing ? 'В погоне украсть нельзя'
    : blocked ? '№09 заблокирована'
    : owned ? 'Карта уже у тебя'
    : sheltered ? 'Из укрытия украсть нельзя'
    : g.lift.ascending ? 'Дождись остановки лифта'
    : meeting ? ''
    : guard.scanning || (near && !ten && g.reader.cardCheck) ? 'Дождись конца проверки'
    : !steal && offRoute ? 'Охранник отвлёкся · Подожди'
    : !steal ? !window.left ? 'Пока нет подходящей остановки' : rear.length ? 'Не успеть за спину' : 'Нет подхода со спины' : '';
  return { id, name, pass, rear, steal, walk, walkSteps, steps, danger, reason, approach, near,
    meeting, forecast: forecast?.plan, window, inspect: owned && !guard.pursuit,
    chasing, disabled: !!guard.pursuit || (!owned && (!eligible || (!steal && !meeting))) };
}
export type GuardPlan = ReturnType<typeof guardPlan>;
