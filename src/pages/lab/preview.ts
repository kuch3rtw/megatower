import { Chef, type ChefClip } from './chef';
import { Visit, type GuestClip } from './guest';
import type { Item, Room } from './layout';

const cook = {
  stove:'Варка', noodles:'В миску', transport:'С миской', setdown:'На стол',
  walk:'Ходьба', komachi:'Холодильник', raw:'К мойке', sink:'Мойка', washed:'К доске',
  prep:'Нарезка', transfer:'К миске', plate:'Сборка', carry:'К стойке', bar:'Подача',
};
const guest = {arrival:'Вход', sit:'Посадка', eat:'Еда', stand:'Подъём', departure:'Выход'};
export const animations = {shift:'Вся смена', ...cook, ...guest};
export type Animation = keyof typeof animations;

export function makePreview(items: Item[], room: Room, id: Animation) {
  if (id === 'shift') return;
  const clip = id in cook ? Chef.preview(items,room,id as ChefClip) : Visit.preview(items,room,id as GuestClip);
  if (!clip) return;
  const chef = clip.actor instanceof Chef ? clip.actor : undefined;
  const visit = clip.actor instanceof Visit ? clip.actor : new Visit([],room);
  let time = 0;
  clip.seek(0);
  return {
    id, chef, visit, duration:clip.duration,
    get progress() { return time/clip.duration; },
    seek(fraction: number) {
      // The exact end belongs to the next task. Show the final pose at 100%.
      time = Math.max(0,Math.min(fraction*clip.duration,clip.duration-1e-6));
      clip.seek(time);
    },
    tick(seconds: number) {
      time = (time+seconds)%clip.duration;
      clip.seek(time);
    },
  };
}
