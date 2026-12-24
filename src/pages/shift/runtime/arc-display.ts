import { pt, seconds, type Game, type Point } from '../../../entities/shift';
import { guardFor, type GuardPlan } from './guard';
import type { View } from './session';
import { element, visible } from './dom';

type Frame = View['camera']['frame'];
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));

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

// A card occupies 64 px. The two controls add another 96 px on the side facing the target.
export function arcLayout(p: Point, frame: Frame, walk: boolean, scout = false, radius = 20) {
  const half = walk ? 126 : 120;
  const x = clamp(p.x, frame.x + half, frame.x + frame.width - half);
  const height = scout ? 64 : 160;
  const top = frame.y + 4, bottom = frame.y + frame.height - 4;
  const above = p.y - top;
  const clearance = walk && Math.abs(x - p.x) < 14 ? 150 : height + 15;
  const below = above < clearance && bottom - p.y > above;
  const gap = Math.max(scout ? 58 : 32, radius + 14);
  const y = clamp(p.y + (below ? gap : -height - gap), top, bottom - height);
  return { x, y, below };
}

export function paintArc(layout: ReturnType<typeof arcLayout>, target: Point, title: string, hint: string,
  walk: boolean, use: boolean, person: boolean, scale: number) {
  const scout = !walk && !use;
  const arc = element('action-arc');
  const { x, y, below } = layout;
  arc.style.translate = Math.round(x) + 'px ' + Math.round(y) + 'px';
  arc.classList.toggle('below', below);
  arc.classList.toggle('single', walk !== use);
  arc.classList.toggle('scout', scout);
  arc.classList.toggle('person', person);
  const w = clamp(156 * scale, 32, 90);
  const h = clamp(258 * scale, 32, 110);
  const pin = pt(target.x - x, target.y - y);
  const start = scout ? below ? 0 : 64 : below ? 96 : 64;
  const dy = pin.y - start;
  const length = Math.hypot(pin.x, dy);
  const inset = person && length ? 4 + length / Math.max(2 * Math.abs(pin.x) / w, 2 * Math.abs(dy) / h) : 0;
  const vars = { 'pin-x': pin.x, 'pin-y': pin.y, 'target-w': w, 'target-h': h,
    'lead-y': start, 'lead-l': Math.max(0, length - inset) };
  for (const [key, value] of Object.entries(vars)) arc.style.setProperty('--' + key, value + 'px');
  arc.style.setProperty('--angle', Math.atan2(dy, pin.x) + 'rad');
  for (const [id, text] of [['arc-title', title], ['arc-hint', hint]]) {
    const label = element(id);
    if (label.textContent !== text) label.textContent = text;
  }
  visible('arc-walk', walk);
  visible('arc-use', use);
  visible('action-arc', true);
}
