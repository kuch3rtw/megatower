import { project, markerPosition, type Obstacle } from './camera';
import type { Chef } from './chef';
import type { Visit } from './guest';
import { size, type Item, type Room } from './layout';
import type { Service } from './service';

const icons = {
  till: 'M4 3l2 1 2-1 2 1 2-1 2 1 2-1v14l-2-1-2 1-2-1-2 1-2-1-2 1z M7 8h6 M7 12h4',
  stove: 'M10 2c1 5-5 5-3 10-2-1-2-3-2-3-5 11 14 12 11 1-1-4-4-6-6-8z M10 17v-4',
  guest: 'M10 17V4 M4 10l6-6 6 6',
  next: 'M3 10l5 5L17 5',
};

function marker(stage: HTMLElement, icon: keyof typeof icons, action: () => void) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'action-pin';
  button.hidden = true;
  button.innerHTML = '<span><svg viewBox="0 0 20 20" aria-hidden="true"><path/></svg><small></small></span>';
  const path = button.querySelector('path')!;
  const label = button.querySelector('small')!;
  path.setAttribute('d',icons[icon]);
  button.onclick = action;
  stage.append(button);
  return {
    button,
    show(text: string, hint: string, chosen = false) {
      button.hidden = false;
      label.textContent = text;
      button.title = hint;
      button.setAttribute('aria-label',hint);
      if (icon === 'guest') {
        button.classList.add('guest-pin');
        button.setAttribute('aria-pressed',String(chosen));
        path.setAttribute('d',chosen ? icons.next : icons.guest);
      }
    },
  };
}

export function actionMarkers(stage: HTMLElement, items: Item[], visits: Visit[], service: Service,
                              getChef: () => Chef, openOrders: () => void, refresh: () => void) {
  const stations = (['till','stove'] as const).map(kind => ({
    index:items.findIndex(item => item.kind === kind),
    pin:marker(stage,kind,kind === 'stove' ? () => { service.startBoil(getChef()); refresh(); } : openOrders),
  }));
  const diners = visits.map(visit => marker(stage,'guest',() => {
    service.selectGuest(visit);
    refresh();
  }));
  const overlays = [document.querySelector<HTMLElement>('#service .queue')!,document.getElementById('feedback')!];
  const all = [...stations.map(s => s.pin),...diners];
  let camera: {room:Room; left:number; top:number; scale:number; width:number; height:number} | undefined;
  let prior = '';
  let visible = false;

  function update(show = visible, force = false) {
    visible = show;
    if (!camera) return;
    const target = service.boilTarget(getChef());
    const boil = target && !target.parallel && !target.prepared ? target.guest : '';
    const tickets = visits.map(visit => service.orders.find(t => t.visit === visit && t !== service.active && visit.hasOrder));
    const key = show ? [boil,...tickets.map(t => t && t.guest + (t === service.next))].join('|') : '';
    if (!force && prior === key) return;
    prior = key;
    for (const pin of all) pin.button.hidden = true;
    if (!show) return;

    const {room,left,top,scale,width,height} = camera;
    const bounds = stage.getBoundingClientRect();
    const occupied: Obstacle[] = overlays.map(element => {
      const area = element.getBoundingClientRect();
      return {left:area.left-bounds.left,right:area.right-bounds.left,
        top:area.top-bounds.top,bottom:area.bottom-bounds.top};
    });
    function place(pin: typeof diners[number], x:number, y:number, z:number) {
      const [u,v] = project(room,x,y,z);
      const px = left + u*scale;
      const py = top + v*scale;
      const point = markerPosition(px,py,width,height,occupied);
      if (!point) {
        pin.button.hidden = true;
        return;
      }
      const {x:cx,y:cy} = point;
      occupied.push({left:cx-38,right:cx+38,top:cy-40,bottom:cy});
      pin.button.style.setProperty('--tip',Math.max(-20,Math.min(20,px-cx))+'px');
      pin.button.style.transform = 'translate('+Math.round(cx)+'px,'+Math.round(cy)+'px) translate(-50%,-100%)';
    }
    for (const {index,pin} of stations) {
      const item = items[index];
      const [w,h] = size(item);
      if (item.kind === 'till') pin.show('Касса','Открыть кассу и улучшения');
      else if (boil) pin.show('Варить',boil + ' · Варить лапшу и готовить овощи одновременно');
      else continue;
      const z = item.kind === 'till' ? 1.94 : 1.8;
      place(pin,item.x+w/2,item.y+h/2,z);
    }
    tickets.forEach((ticket,i) => {
      const seat = visits[i].seated;
      if (!ticket || !seat) return;
      const chosen = ticket === service.next;
      diners[i].show(ticket.guest,ticket.guest + ' · ' + (chosen ? 'Снять приоритет' : 'Готовить следующим'),chosen);
      place(diners[i],seat.x,seat.y,1.81);
    });
  }
  function position(room:Room,left:number,top:number,scale:number) {
    camera = {room,left,top,scale,width:stage.clientWidth,height:stage.clientHeight};
    update(visible,true);
  }
  return {update,position};
}
