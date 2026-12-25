import { firstJob } from '../lab/komachi.json';
import { project } from '../lab/camera';
import type { Cell } from '../lab/path';
import type { GuestPlace } from '../lab/guest';
import { rooms } from './route';

export type Speaker = 'cook' | 'customer';
const names = {cook:'Повар',customer:'Посетитель'};
export const speechIcon='M4 5h24v17H15l-7 6v-6H4z M10 13h.5m5.5 0h.5m5.5 0h.5';

export class FirstJob {
  private stage:'new'|'lead'|'accepted'|'delivered'='new';

  private hasCase=false;
  get carrying() { return this.hasCase; }
  get canDeliver() { return this.hasCase && this.stage!=='delivered'; }

  get objective() {
    if (this.canDeliver) return 'Тихий груз · Передать К-17 гостю';
    if (this.stage==='lead') return 'Поговорить с гостем за дальним столом';
    if (this.stage==='accepted') return 'Тихий груз · Достать К-17 со склада';
    return '';
  }

  get prompt() {
    if (this.canDeliver) return 'customer';
    return this.stage==='new' ? 'cook' : this.stage==='lead' ? 'customer' : undefined;
  }

  hearCook() {
    if (this.stage==='new') this.stage='lead';
  }

  accept() {
    if (this.stage!=='delivered') this.stage='accepted';
  }

  returned(carrying:boolean) {
    // An empty repeat trip cannot consume the case already brought back.
    if (carrying) this.hasCase=true;
  }

  deliver() {
    if (!this.canDeliver) return false;
    this.hasCase=false;
    this.stage='delivered';
    return true;
  }

  dialogue(who:Speaker) {
    if (this.stage==='delivered') return {line:who==='customer'
      ? 'С тобой ещё свяжутся.' : 'Слышал, ты помог тому парню.'};
    if (this.canDeliver) {
      if (who==='cook') return {line:'Он всё ещё в зале. За тем же столиком у стены.'};
      return {
        task:'Тихий груз',
        line:this.stage==='accepted' ? 'Ты вернулся! Дай взглянуть на маркировку… Да, К-17. Это он.'
          : 'Погоди, это К-17 со склада? Я как раз искал человека, который сможет его достать. Отдашь мне кейс?',
        reply:'Передать К-17',
      };
    }
    if (this.stage==='accepted') return {line:who==='cook'
      ? 'На склад собрался? Лифт в холле довезёт до технического этажа.'
      : 'Кейс с маркировкой К-17. С технического этажа на склад идёт грузовая платформа.'};
    if (who==='cook' && this.stage==='lead') return {line:'Вон он, за дальним столиком. Сидит один, в оранжевой куртке.'};
    if (who==='cook') return {
      line:'Рэн, ищешь работу? В зале парень в оранжевой куртке. Ему нужно что-то достать. Он один, за дальним столиком.',
      reply:'Загляну к нему',
    };
    return {
      task:'Тихий груз',
      line:'Мне нужен кейс со склада. На крышке маркировка К-17. Сможешь пробраться внутрь и вынести его?',
      reply:'Берусь',
    };
  }
}

export function speakerAt(index:number,cook:Cell,seat?:GuestPlace) {
  if (index!==1 && (index!==2 || !seat)) return;
  const who:Speaker=index===1 ? 'cook' : 'customer';
  const at=firstJob[who];
  const x=index===1 ? cook.x+.5 : seat!.x, y=index===1 ? cook.y+.5 : seat!.y;
  const [u,v]=project(rooms[index],x,y,index===1 ? 1.65 : 1.38+seat!.lift);
  return {who,at,u,v,name:names[who],angle:Math.atan2(x-at.x-.5,y-at.y-.5)};
}
export type SpeakerPoint=NonNullable<ReturnType<typeof speakerAt>>;
