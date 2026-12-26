import { stopWindow } from './guard-position';
import { dist, type Game, type Point } from '../../../entities/shift';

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
  const window = stopWindow(g, guard);
  const plan = g.theft.planApproach(id, paused);
  const { destination, rear } = plan;
  const near = eligible && plan.near;
  const steal = eligible ? plan.steal : undefined;
  const steps = eligible ? plan.steps : undefined;
  const dangerous = (cell: Point) => g.guards.some(n => n.inside === guard.inside &&
    n.drawsSector(g) && (dist(cell, n.pos) < .8 || n.sees(g, cell)));
  const approach = !!steal && !near;
  const direct = g.player.planWalk(floor, paused);
  const walk = approach ? steal : direct?.length && direct.every(p => dist(p, guard.pos) >= .57) ? floor : destination;
  const walkSteps = walk && g.player.planWalk(walk, paused);
  const danger = steps?.filter(dangerous) ?? [];
  const chasing = !!guard.pursuit || !!g.chase.local;
  const reason = chasing ? 'В погоне украсть нельзя'
    : blocked ? '№09 заблокирована'
    : owned ? 'Карта уже у тебя'
    : sheltered ? 'Из укрытия украсть нельзя'
    : g.lift.ascending ? 'Дождись остановки лифта'
    : guard.scanning ? 'Дождись конца проверки'
    : !steal ? 'Нет подхода со спины'
    : danger.length ? 'Путь на виду'
    : !ten && g.reader.cardCheck ? steps?.length === 1 ? 'Шаг и ожидание карты' : 'Рэн дождётся карты'
    : steps?.length === 1 ? 'Один тихий шаг' : '';
  return { id, name, pass, rear, steal, walk, walkSteps, steps, danger, reason, approach, near,
    window, inspect: owned && !guard.pursuit, chasing, disabled: !steal };
}
export type GuardPlan = ReturnType<typeof guardPlan>;
