import { seconds, type Game, type Point } from '../../../entities/shift';
import { guardFor, type GuardPlan } from './guard';
import { arcLayout, positionArc } from '../../../shared/ui/arc-layout';
import { element, visible } from './dom';

export { arcLayout };

export function guardHint(g: Game, plan: GuardPlan) {
  const { id, reason, meeting, near, danger, window } = plan;
  const npc = guardFor(g, id)!;
  if (plan.inspect && !plan.chasing) {
    const status = npc.visible ? 'Видит Рэна' : npc.suspicion ? 'Насторожен' : npc.wait ? 'На посту' : 'Патрулирует';
    return status + ' · Карта у тебя';
  }
  if (reason) return reason;
  const time = (t: number) => Math.ceil(Math.max(0, seconds(t))) + ' с';
  if (meeting) {
    const action = meeting.stop.activity;
    const post = action === 'reader' ? 'У двери' : action === 'tablet' ? 'У терминала' :
      action === 'inspect' ? 'Осмотр груза' : 'Остановка';
    return (danger.length ? 'Опасный путь' : post) + ' · перехват через ' + time(meeting.ready - g.time);
  }
  const action = near ? 'Можно украсть с места' : danger.length ? 'Путь на виду' : 'Тихий подход';
  return action + (window.left ? ' · ' + time(window.left) : '');
}

export function paintArc(layout: ReturnType<typeof arcLayout>, target: Point, title: string, hint: string,
  walk: boolean, use: boolean, person: boolean, scale: number, hide = false) {
  const arc = element('action-arc');
  positionArc(arc, layout, target, walk, use, person, scale);
  arc.classList.toggle('tunnel',hide);
  arc.classList.toggle('triple',hide && walk);
  if (hide) arc.classList.remove('single');
  visible('arc-hide',hide);
  for (const [id, text] of [['arc-title', title], ['arc-hint', hint]]) {
    const label = element(id);
    if (label.textContent !== text) label.textContent = text;
  }
  visible('arc-walk', walk);
  visible('arc-use', use);
  visible('action-arc', true);
}
